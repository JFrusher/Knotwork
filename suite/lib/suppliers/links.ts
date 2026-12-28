import { fetchBrand } from "@/lib/brand/brand";
import { create } from "zustand";
import type { Knotwork } from "@jfrusher/knotwork";
import { localDay } from "@/lib/dates";
import { fingerprint } from "@/lib/documents/fingerprint";
import { importShareKey, newShareKey, seal } from "@/lib/share/crypto";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { callSheet } from "./callSheet";
import type { SupplierLink } from "./store";
import { reportError } from "@/lib/sentry/report";

type Raw = Record<string, unknown>;

export function supplierUrl(link: SupplierLink, origin: string): string {
  return `${origin}/supplier/${link.token}#k=${link.key}`;
}

/** Whether the sheet has changed since the supplier confirmed it. */
export function changedSinceConfirmed(link: SupplierLink): boolean {
  return link.confirmedAt !== null && Date.parse(link.publishedAt) > Date.parse(link.confirmedAt);
}

/**
 * The crew slice as stored, with each supplier's confirmation through their
 * link carried into `confirmedOn` — the day it happened, where the user is.
 * Only ever later: a date typed in by hand that is newer stays. Null when
 * nothing changes, so nothing is written.
 */
function withConfirmations(crew: Raw, links: SupplierLink[]): Raw | null {
  const teams = Array.isArray(crew["teams"]) ? (crew["teams"] as Raw[]) : [];
  let changed = false;
  const next = teams.map((team) => {
    const confirmedAt = links.find((link) => link.teamId === team["id"])?.confirmedAt;
    if (!confirmedAt) return team;
    const on = localDay(new Date(confirmedAt));
    const held = typeof team["confirmedOn"] === "string" ? team["confirmedOn"] : "";
    if (held >= on) return team;
    changed = true;
    return { ...team, confirmedOn: on };
  });
  return changed ? { ...crew, teams: next } : null;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || body === null) throw new Error(body?.error ?? "Suppliers' links could not be reached.");
  return body;
}

async function fetchLinks(weddingId: string): Promise<SupplierLink[]> {
  return (await readJson<{ links: SupplierLink[] }>(await fetch(`/api/suppliers?wedding=${encodeURIComponent(weddingId)}`))).links;
}

/** Seal this supplier's sheet as it is now and publish it — under their link's own key, once it has one. Null when that link has been taken down. */
async function publishNow(weddingId: string, doc: Knotwork, teamId: string, held: SupplierLink | null): Promise<SupplierLink | null> {
  const sheet = callSheet(doc, teamId, await fetchBrand(weddingId));
  if (!sheet) throw new Error("That supplier is no longer on the wedding.");
  const key = held?.key ?? (await newShareKey()).encoded;
  // Without the planner's details: a new logo alone must not undo a supplier's confirmation.
  const seen = fingerprint(callSheet(doc, teamId, null));
  const sealed = await seal(await importShareKey(key), sheet);
  const response = await fetch("/api/suppliers", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ weddingId, teamId, key, token: held?.token, fingerprint: seen, ...sealed }),
  });
  // Taken down since this device read it: it stays down.
  if (response.status === 410) return null;
  if (response.status === 409) {
    // Published first from another device, under its key: use that one.
    const published = (await fetchLinks(weddingId)).find((link) => link.teamId === teamId);
    if (!published) throw new Error("The supplier's link could not be published.");
    return publishNow(weddingId, doc, teamId, published);
  }
  const { token, publishedAt } = await readJson<{ token: string; publishedAt: string }>(response);
  return { teamId, token, key, fingerprint: seen, publishedAt, confirmedAt: held?.confirmedAt ?? null, sharedEmail: held?.sharedEmail ?? null };
}

async function takeDownNow(weddingId: string, teamId: string): Promise<void> {
  await readJson(
    await fetch("/api/suppliers", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId, teamId }),
    }),
  );
}

/** Suppliers' confirmations into the wedding — written as nobody's edit, since nobody here made it. */
function applyConfirmations(links: SupplierLink[]): void {
  const store = useKnotworkStore.getState();
  const crew = store.raw["crew"];
  if (!crew || typeof crew !== "object") return;
  const next = withConfirmations(crew as Raw, links);
  if (next) store.setSlice("crew", next, { label: "suppliers' confirmations", silent: true });
}

/**
 * Each supplier's link to their own call sheet, kept current.
 *
 * Published once, a link republishes itself whenever what that supplier sees
 * changes — a job moved, a time changed — so nobody arrives for the time on
 * an old sheet. A supplier removed from the wedding has their link taken
 * down: nothing here could reach it any more, and it would go stale.
 */
interface SupplierLinksState {
  weddingId: string | null;
  /** Undefined until read. */
  links: SupplierLink[] | undefined;
  problem: string | null;
  load: (weddingId: string) => Promise<void>;
  publish: (teamId: string) => Promise<void>;
  takeDown: (teamId: string) => Promise<void>;
  /** Null stops sharing by email. */
  shareWith: (teamId: string, email: string | null) => Promise<void>;
  /** Republish each link whose sheet has changed since it was published. */
  keepCurrent: () => Promise<void>;
}

export const useSupplierLinks = create<SupplierLinksState>()((set, get) => {
  let pending = Promise.resolve();
  // One at a time: a refresh under way must not bring back a link just taken down, or hide one just made.
  const attempt = (work: () => Promise<Partial<SupplierLinksState>>) =>
    (pending = pending.then(async () => {
      try {
        set({ ...(await work()), problem: null });
      } catch (cause) {
        reportError(cause, "supplier link");
        set({ problem: cause instanceof Error ? cause.message : String(cause) });
      }
    }));
  const wedding = () => {
    const { weddingId } = get();
    if (!weddingId) throw new Error("This wedding is not on an account yet.");
    return weddingId;
  };
  const others = (teamId: string) => (get().links ?? []).filter((link) => link.teamId !== teamId);

  useKnotworkStore.subscribe((state, previous) => {
    if (state.weddingId !== previous.weddingId) set({ weddingId: null, links: undefined, problem: null });
  });

  return {
    weddingId: null,
    links: undefined,
    problem: null,
    load: (weddingId) => {
      // Known before the read, so one that fails is tried again.
      if (get().weddingId !== weddingId) set({ weddingId, links: undefined, problem: null });
      return attempt(async () => {
        const links = await fetchLinks(weddingId);
        applyConfirmations(links);
        return get().weddingId === weddingId ? { links } : {};
      });
    },
    publish: (teamId) =>
      attempt(async () => {
        const held = get().links?.find((link) => link.teamId === teamId) ?? null;
        const published = await publishNow(wedding(), useKnotworkStore.getState().doc, teamId, held);
        if (!published) {
          set({ links: others(teamId) });
          throw new Error("That link was taken down or renewed on another device. Try again.");
        }
        return { links: [...others(teamId), published] };
      }),
    takeDown: (teamId) =>
      attempt(async () => {
        await takeDownNow(wedding(), teamId);
        return { links: others(teamId) };
      }),
    shareWith: (teamId, email) =>
      attempt(async () => {
        await readJson(
          await fetch("/api/suppliers", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ weddingId: wedding(), teamId, email }),
          }),
        );
        return { links: (get().links ?? []).map((link) => (link.teamId === teamId ? { ...link, sharedEmail: email } : link)) };
      }),
    keepCurrent: () =>
      attempt(async () => {
        // Read again first: a partner's device may already have republished
        // this very change, and a supplier may have confirmed since.
        const weddingId = wedding();
        const held = get().links?.length;
        const current = await fetchLinks(weddingId);
        // Finding none says nothing about one published while this was looking.
        // Unless the first read failed: then this is the answer to it.
        if (!held && current.length === 0) return get().links === undefined ? { links: [] } : {};
        // This device's copy may be old until the account answers: it would take down links for people a partner has added since.
        if (useKnotworkStore.getState().cloudUnstarted) return {};
        applyConfirmations(current);
        const { doc } = useKnotworkStore.getState();
        const links: SupplierLink[] = [];
        // Removals first: a republish that fails must not leave one of them live.
        const kept: SupplierLink[] = [];
        for (const link of current) {
          // While a crew clash is unanswered this device's crew may lack someone a partner added.
          if (callSheet(doc, link.teamId, null) || useKnotworkStore.getState().cloudConflicts.some((c) => c.key === "crew")) kept.push(link);
          else await takeDownNow(weddingId, link.teamId);
        }
        for (const link of kept) {
          const sheet = callSheet(doc, link.teamId, null);
          if (!sheet || fingerprint(sheet) === link.fingerprint) links.push(link);
          else {
            const published = await publishNow(weddingId, doc, link.teamId, link);
            if (published) links.push(published);
          }
        }
        return { links };
      }),
  };
});
