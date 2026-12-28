"use client";

import { useEffect } from "react";
import { useHelperLinks } from "@/lib/helpers/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRepublish } from "@/lib/share/useRepublish";

/** After the last edit, so an evening on the running order republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;
/** How often the helpers' ticks are read again, while there are links and the page is on screen. */
const TICKS_MS = 60_000;

/**
 * Keeps helpers' links current, from whichever page is open: reads them once
 * the wedding is known, then republishes a few seconds after a change, and
 * reads what helpers have ticked every minute.
 * Before any wedding is on an account, nothing happens.
 */
export function HelperLinkKeeper() {
  const republish = useRepublish(useHelperLinks);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useHelperLinks((s) => s.load);
  const unstarted = useKnotworkStore((s) => s.cloudUnstarted);

  useEffect(() => {
    if (!weddingId) return;
    // Then once on opening: a change made just before the last page closed, or before the links were read, is still to be sent.
    // And again once an account that was out of reach answers: until then `keepCurrent` does nothing.
    void load(weddingId).then(republish);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && useHelperLinks.getState().links?.length) void load(weddingId);
    }, TICKS_MS);
    return () => clearInterval(timer);
  }, [weddingId, load, unstarted, republish]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useKnotworkStore.subscribe((state, prev) => {
      // None known to this device is asked about too: a partner may have published since it last looked.
      if (state.doc === prev.doc || !useHelperLinks.getState().weddingId) return;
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
