import { create } from "zustand";
import { fingerprint } from "@/lib/documents/fingerprint";
import { importShareKey, newShareKey, seal } from "@/lib/share/crypto";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { rsvpForm } from "./form";
import { readRsvp } from "./settings";
import type { RsvpLink, SealedAnswer } from "./store";
import { reportError } from "@/lib/sentry/report";

/** The link's address; with a household, one that opens on that household's people, and with a person, on them. */
export function rsvpUrl(link: RsvpLink, origin: string, who: { household?: string; person?: string } = {}): string {
  return `${origin}/rsvp/${link.token}#k=${link.key}${who.household ? `&h=${encodeURIComponent(who.household)}` : ""}${who.person ? `&p=${encodeURIComponent(who.person)}` : ""}`;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || body === null) throw new Error(body?.error ?? "RSVP links could not be reached.");
  return body;
}

export const fetchLinks = async (weddingId: string) =>
  readJson<{ links: RsvpLink[]; answers: SealedAnswer[] }>(await fetch(`/api/rsvp?wedding=${encodeURIComponent(weddingId)}`));

/** Seal the form as it stands and publish it, under the link's own key once it has one. */
async function publishNow(weddingId: string, linkId: string, held: RsvpLink | null): Promise<RsvpLink> {
  const settings = readRsvp(useKnotworkStore.getState().doc).links[linkId];
  if (!settings) throw new Error("That link is no longer in your settings.");
  const key = held?.key ?? (await newShareKey()).encoded;
  const form = await rsvpForm(useKnotworkStore.getState().doc, settings);
  const seen = fingerprint(form);
  const sealed = await seal(await importShareKey(key), form);
  const published = await readJson<{ token: string; publishedAt: string }>(
    await fetch("/api/rsvp", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId, linkId, key, fingerprint: seen, closesAt: settings.closesAt, acceptsLate: settings.acceptsLate, ...sealed }),
    }),
  );
  return { linkId, token: published.token, key, fingerprint: seen, closesAt: settings.closesAt, acceptsLate: settings.acceptsLate, publishedAt: published.publishedAt };
}

/**
 * The wedding's RSVP links as the server holds them. A link keeps itself
 * current: when the guest list changes who it names, or its settings change,
 * `keepCurrent` seals the new form under the same token and key.
 */
interface RsvpLinksState {
  weddingId: string | null;
  /** Undefined until read. */
  links: RsvpLink[] | undefined;
  /** Sealed answers the server holds, applied or not. */
  answers: SealedAnswer[];
  problem: string | null;
  load: (weddingId: string) => Promise<void>;
  publish: (linkId: string) => Promise<void>;
  takeDown: (linkId: string) => Promise<void>;
  keepCurrent: () => Promise<void>;
}

export const useRsvpLinks = create<RsvpLinksState>()((set, get) => {
  // One at a time, so a refresh cannot undo a later publish or take-down.
  let pending = Promise.resolve();
  const run = (work: (weddingId: string) => Promise<Partial<RsvpLinksState>>) => {
    // The wedding this was asked of, not whichever is open when its turn comes.
    const asked = get().weddingId;
    pending = pending.then(async () => {
      const weddingId = asked;
      try {
        if (get().weddingId !== weddingId) return;
        if (!weddingId) throw new Error("This wedding is not on an account yet.");
        const result = await work(weddingId);
        if (get().weddingId === weddingId) set({ ...result, problem: null });
      } catch (cause) {
        reportError(cause, "reply link");
        set({ problem: cause instanceof Error ? cause.message : String(cause) });
      }
    });
    return pending;
  };
  const without = (linkId: string) => (get().links ?? []).filter((link) => link.linkId !== linkId);

  useKnotworkStore.subscribe((state, previous) => {
    if (state.weddingId !== previous.weddingId) set({ weddingId: null, links: undefined, answers: [], problem: null });
  });

  return {
    weddingId: null,
    links: undefined,
    answers: [],
    problem: null,
    load: (weddingId) => {
      if (get().weddingId !== weddingId) set({ weddingId, links: undefined, answers: [], problem: null });
      return run(async (id) => {
        const { links, answers } = await fetchLinks(id);
        return { links, answers };
      });
    },
    publish: (linkId) =>
      run(async (weddingId) => {
        const held = get().links?.find((link) => link.linkId === linkId) ?? null;
        return { links: [...without(linkId), await publishNow(weddingId, linkId, held)] };
      }),
    takeDown: (linkId) =>
      run(async (weddingId) => {
        await readJson(await fetch("/api/rsvp", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ weddingId, linkId }) }));
        return { links: without(linkId) };
      }),
    keepCurrent: () =>
      run(async (weddingId) => {
        const { doc } = useKnotworkStore.getState();
        const settings = readRsvp(doc).links;
        const links: RsvpLink[] = [];
        for (const link of (await fetchLinks(weddingId)).links) {
          const entry = settings[link.linkId];
          // A link its settings no longer hold is the couple's to take down; it is left as it is.
          if (!entry) links.push(link);
          else if (fingerprint(await rsvpForm(doc, entry)) === link.fingerprint && entry.closesAt === link.closesAt && entry.acceptsLate === link.acceptsLate) links.push(link);
          else links.push(await publishNow(weddingId, link.linkId, link));
        }
        return { links };
      }),
  };
});
