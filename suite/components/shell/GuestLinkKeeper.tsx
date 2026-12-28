"use client";

import { useEffect } from "react";
import { useGuestLink } from "@/lib/share/guestLink";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRepublish } from "@/lib/share/useRepublish";

/** After the last edit, so an evening of seating republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/**
 * Keeps a published guest link current, from whichever page is open: reads
 * the link once the wedding is known, then republishes a few seconds after
 * what guests would see changes.
 */
export function GuestLinkKeeper() {
  const republish = useRepublish(useGuestLink);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useGuestLink((s) => s.load);

  useEffect(() => {
    // Once on opening, too: a link published by older code is brought up to date without waiting for an edit.
    if (weddingId) void load(weddingId).then(republish);
  }, [weddingId, load, republish]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useKnotworkStore.subscribe((state, prev) => {
      // None known to this device is asked about too: a partner may have published since it last looked.
      if (state.doc === prev.doc || !useGuestLink.getState().weddingId) return;
      clearTimeout(timer);
      timer = setTimeout(republish, REPUBLISH_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [republish]);

  return null;
}
