"use client";

import { useEffect } from "react";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRepublish } from "@/lib/share/useRepublish";

/** After the last edit, so an evening on the website republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/** Keeps a published website current from whichever page is open. Nothing is sent while it is not published. */
export function SiteLinkKeeper() {
  const republish = useRepublish(useSiteLink);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useSiteLink((s) => s.load);

  useEffect(() => {
    // Once on opening, too: a site published by older code is brought up to date without waiting for an edit.
    if (weddingId) void load(weddingId).then(() => {
      // A first read that failed left no link to go by, and is tried again too.
      const { link, problem } = useSiteLink.getState();
      if (link || problem) republish();
    });
  }, [weddingId, load, republish]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      // Not published as far as this device knows is asked again too: a partner may have published since it last looked.
      if (!useSiteLink.getState().weddingId) return;
      clearTimeout(timer);
      timer = setTimeout(republish, REPUBLISH_DELAY_MS);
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
      // The seat finder likewise is the seat link.
      useGuestLink.subscribe((state, prev) => {
        if (state.link !== undefined && state.link?.token !== prev.link?.token) soon();
      }),
    ];
    return () => {
      clearTimeout(timer);
      for (const stop of stops) stop();
    };
  }, [republish]);

  return null;
}
