"use client";

import { useEffect } from "react";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useSiteLink } from "@/lib/site/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** After the last edit, so an evening on the website republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/** Keeps a published website current from whichever page is open. Nothing happens while it is not published. */
export function SiteLinkKeeper() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useSiteLink((s) => s.load);

  useEffect(() => {
    // Once on opening, too: a site published by older code is brought up to date without waiting for an edit.
    if (weddingId) void load(weddingId).then(() => useSiteLink.getState().link && useSiteLink.getState().keepCurrent());
  }, [weddingId, load]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      // Not yet read (the first read failed) is tried again; not published is left alone.
      const { weddingId: open, link } = useSiteLink.getState();
      if (!open || link === null) return;
      clearTimeout(timer);
      timer = setTimeout(() => void useSiteLink.getState().keepCurrent(), REPUBLISH_DELAY_MS);
    };
    const stops = [
      useKnotworkStore.subscribe((state, prev) => {
        if (state.doc !== prev.doc) soon();
      }),
      // The reply form inside the page is an RSVP link: made or taken down, the page changes. It is read every minute, so compare.
      useRsvpLinks.subscribe((state, prev) => {
        const tokens = (links: typeof state.links) => links?.map((link) => link.token).sort().join();
        if (state.links && tokens(state.links) !== tokens(prev.links)) soon();
      }),
    ];
    return () => {
      clearTimeout(timer);
      for (const stop of stops) stop();
    };
  }, []);

  return null;
}
