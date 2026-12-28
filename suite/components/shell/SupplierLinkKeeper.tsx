"use client";

import { useEffect } from "react";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRepublish } from "@/lib/share/useRepublish";

/** After the last edit, so an evening on the running order republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/**
 * Keeps suppliers' links current, from whichever page is open: reads them —
 * and any confirmations — once the wedding is known, then republishes a few
 * seconds after a change.
 */
export function SupplierLinkKeeper() {
  const republish = useRepublish(useSupplierLinks);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useSupplierLinks((s) => s.load);
  const unstarted = useKnotworkStore((s) => s.cloudUnstarted);

  useEffect(() => {
    // Then once on opening: a change made just before the last page closed, or before the links were read, is still to be sent.
    // And again once an account that was out of reach answers: until then `keepCurrent` does nothing.
    if (!weddingId) return;
    void load(weddingId).then(republish);
  }, [weddingId, load, unstarted, republish]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useKnotworkStore.subscribe((state, prev) => {
      // None known to this device is asked about too: a partner may have published since it last looked.
      if (state.doc === prev.doc || !useSupplierLinks.getState().weddingId) return;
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
