import { create } from "zustand";
import { fingerprint } from "@/lib/documents/fingerprint";
import { fetchLinks } from "@/lib/rsvp/links";
import { reportError } from "@/lib/sentry/report";
import { importShareKey, newShareKey, seal, sealBytes } from "@/lib/share/crypto";
import { fetchGuestLink } from "@/lib/share/guestLink";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { photoBytes } from "./photo";
import { readPhoto } from "./site";
import { replyLink, siteSnapshot } from "./snapshot";
import type { PublishSite, SiteLink } from "./store";

/** The website's address; with a household, one whose reply form opens on that household's people, and `to: "seats"` opens at Find your seat. */
export function siteUrl(link: SiteLink, origin: string, who: { household?: string; to?: "seats" } = {}): string {
  return `${origin}/site/${link.token}#k=${link.key}${who.household ? `&h=${encodeURIComponent(who.household)}` : ""}${who.to ? `&to=${who.to}` : ""}`;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || body === null) throw new Error(body?.error ?? "Your website could not be reached.");
  return body;
}

const fetchLink = async (weddingId: string) =>
  (await readJson<{ link: SiteLink | null }>(await fetch(`/api/site?wedding=${encodeURIComponent(weddingId)}`))).link;

/** The site as it stands, and whether that is what guests already have. */
async function standing(weddingId: string, held: SiteLink | null) {
  // Read afresh: a partner may have set the reply form or seat link up since, and publishing without it would take it off the site.
  const [{ links }, seats] = await Promise.all([fetchLinks(weddingId), fetchGuestLink(weddingId)]);
  const { doc } = useKnotworkStore.getState();
  const page = siteSnapshot(doc, replyLink(doc, links), seats);
  const photoId = readPhoto(doc.site);
  const bytes = photoId && photoId !== held?.photoId ? await photoBytes(photoId) : null;
  const seen = fingerprint(page);
  return { page, photoId, bytes, seen, missing: photoId !== null && photoId !== held?.photoId && !bytes };
}

/** Seal the site and publish it, under the link's own key once it has one. A refresh only ever updates `held`; null when that is gone. */
async function publishNow(weddingId: string, held: SiteLink | null, { page, photoId, bytes, seen, missing }: Awaited<ReturnType<typeof standing>>, refresh: boolean): Promise<SiteLink | null> {
  const encoded = held?.key ?? (await newShareKey()).encoded;
  const key = await importShareKey(encoded);
  // A photo this device has not been sent yet is published by the one that has it; until then the old one stays.
  const id = missing ? (held?.photoId ?? null) : photoId;
  const photo: PublishSite["photo"] = id ? { id, sealed: bytes ? await sealBytes(key, bytes) : null } : null;
  const response = await fetch("/api/site", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ weddingId, key: encoded, fingerprint: seen, ...(await seal(key, page)), photo, token: refresh ? held!.token : null }),
  });
  if (refresh && response.status === 409) return null;
  const { token, publishedAt } = await readJson<{ token: string; publishedAt: string }>(response);
  return { token, key: encoded, fingerprint: seen, photoId: id, publishedAt };
}

/**
 * The wedding's published website. Nothing reaches guests until the couple
 * publish; from then on it keeps itself current, under the same link.
 */
interface SiteLinkState {
  weddingId: string | null;
  /** Undefined until read; null when it is not published. */
  link: SiteLink | null | undefined;
  problem: string | null;
  load: (weddingId: string) => Promise<void>;
  publish: () => Promise<void>;
  takeDown: () => Promise<void>;
  /** Publish again if what guests see has changed since. */
  keepCurrent: () => Promise<void>;
}

export const useSiteLink = create<SiteLinkState>()((set, get) => {
  // One at a time, so a refresh under way cannot bring back a site just taken down.
  let pending = Promise.resolve();
  const run = (work: (weddingId: string) => Promise<SiteLink | null>) => {
    // The wedding this was asked of, not whichever is open when its turn comes.
    const asked = get().weddingId;
    pending = pending.then(async () => {
      try {
        if (get().weddingId !== asked) return;
        if (!asked) throw new Error("This wedding is not on an account yet.");
        const link = await work(asked);
        if (get().weddingId === asked) set({ link, problem: null });
      } catch (cause) {
        reportError(cause, "website link");
        if (get().weddingId === asked) set({ problem: cause instanceof Error ? cause.message : String(cause) });
      }
    });
    return pending;
  };

  useKnotworkStore.subscribe((state, previous) => {
    if (state.weddingId !== previous.weddingId) set({ weddingId: null, link: undefined, problem: null });
  });

  return {
    weddingId: null,
    link: undefined,
    problem: null,
    load: (weddingId) => {
      if (get().weddingId !== weddingId) set({ weddingId, link: undefined, problem: null });
      return run(fetchLink);
    },
    publish: () =>
      run(async (weddingId) => {
        const held = await fetchLink(weddingId);
        const now = await standing(weddingId, held);
        if (now.missing) throw new Error("Your cover photo has not reached this device yet. Wait a moment and try again, or choose it again.");
        return publishNow(weddingId, held, now, false);
      }),
    takeDown: () =>
      run(async (weddingId) => {
        await readJson(await fetch("/api/site", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ weddingId }) }));
        return null;
      }),
    keepCurrent: () =>
      run(async (weddingId) => {
        // Read again first: a partner's device may already have published this very change, or taken the site down.
        const held = await fetchLink(weddingId);
        if (!held) return null;
        const now = await standing(weddingId, held);
        if (now.seen === held.fingerprint && (now.photoId === held.photoId || now.missing)) return held;
        return (await publishNow(weddingId, held, now, true)) ?? fetchLink(weddingId);
      }),
  };
});
