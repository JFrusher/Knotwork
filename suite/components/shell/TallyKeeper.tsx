"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { placeOf, readTally, withPending } from "@/lib/tally/tally";
import { noteMinutes, takePending } from "@/lib/tally/tracker";

const TICK_MS = 15_000;
/** Time counts only while the person did something in the last minute. */
const IDLE_MS = 60_000;
const WRITE_MS = 5 * 60_000;

/**
 * Counts the minutes the couple spend in each tool, and writes the counted
 * minutes, edits, undos and moves into the wedding's tally every few minutes
 * and when the tab is hidden. Counts nothing in the example wedding.
 */
export function TallyKeeper() {
  const pathname = usePathname();
  const weddingId = useKnotworkStore((s) => s.weddingId);

  // What was counted in one wedding is not another's: switching drops it, at most a few minutes' worth.
  useEffect(() => () => void takePending(), [weddingId]);

  useEffect(() => {
    let lastInput = Date.now();
    const touch = () => {
      lastInput = Date.now();
    };
    const write = () => {
      const { status, raw, doc, setSlice } = useKnotworkStore.getState();
      if (status !== "ready" || isExampleWedding(raw)) return;
      setSlice("tally", withPending(readTally(doc), takePending()), { silent: true });
    };
    const tick = setInterval(() => {
      const state = useKnotworkStore.getState();
      if (state.status !== "ready" || isExampleWedding(state.raw)) return;
      if (document.visibilityState === "visible" && Date.now() - lastInput < IDLE_MS) noteMinutes(placeOf(pathname), TICK_MS / 60_000, new Date());
    }, TICK_MS);
    const save = setInterval(write, WRITE_MS);
    const hidden = () => document.visibilityState === "hidden" && write();
    for (const event of ["pointerdown", "keydown", "scroll"]) window.addEventListener(event, touch, { passive: true });
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(tick);
      clearInterval(save);
      for (const event of ["pointerdown", "keydown", "scroll"]) window.removeEventListener(event, touch);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [pathname]);

  return null;
}
