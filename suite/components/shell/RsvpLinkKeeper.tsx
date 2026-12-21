"use client";

import { useEffect } from "react";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** After the last edit, so an evening on the guest list republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/** Keeps RSVP links current from whichever page is open. Nothing happens while there are none. */
export function RsvpLinkKeeper() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useRsvpLinks((s) => s.load);

  useEffect(() => {
    if (weddingId) void load(weddingId);
  }, [weddingId, load]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useKnotworkStore.subscribe((state, prev) => {
      if (state.doc === prev.doc || !useRsvpLinks.getState().links?.length) return;
      clearTimeout(timer);
      timer = setTimeout(() => void useRsvpLinks.getState().keepCurrent(), REPUBLISH_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  return null;
}
