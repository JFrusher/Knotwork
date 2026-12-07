"use client";

import { create } from "zustand";
import type { Knotwork } from "@jfrusher/knotwork";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { applyNudge, nudgesFor, type Nudge, type Question } from "./rules";

/**
 * Watches the person's own edits and, once they pause, says what those edits
 * mean elsewhere. Undo, redo, a restore and the cloud's copy move the starting
 * point without a word: only what the person did is news.
 */

/** Long enough that typing a name is one change, not one per letter. */
const QUIET_MS = 1500;

interface NudgeState {
  queue: Nudge[];
  dismiss: (key: string) => void;
  apply: (nudge: Nudge, keep: { tasks: string[]; yes: Question[] }) => void;
}

let baseline: Knotwork | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function settle(doc: Knotwork) {
  clearTimeout(timer);
  baseline = doc;
}

export const useNudges = create<NudgeState>((set, get) => ({
  queue: [],
  dismiss: (key) => set({ queue: get().queue.filter((n) => n.key !== key) }),
  apply: (nudge, keep) => {
    const store = useKnotworkStore.getState();
    store.setSlices(applyNudge(store.raw, nudge, keep), { label: `Follow-up: ${nudge.title}` });
    // What Apply wrote is the answer to this nudge, not a change to nudge about.
    settle(useKnotworkStore.getState().doc);
    get().dismiss(nudge.key);
  },
}));

/** Start watching; returns the way to stop. */
export function watchNudges(): () => void {
  settle(useKnotworkStore.getState().doc);
  return useKnotworkStore.subscribe((state, prev) => {
    if (state.doc === prev.doc) return;
    if (state.edits === prev.edits || state.weddingId !== prev.weddingId) return settle(state.doc);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = useKnotworkStore.getState().doc;
      const found = nudgesFor(baseline!, now);
      baseline = now;
      if (found.length === 0) return;
      // The same thing raised again replaces what was waiting, rather than queueing twice.
      const keys = new Set(found.map((nudge) => nudge.key));
      useNudges.setState({ queue: [...useNudges.getState().queue.filter((nudge) => !keys.has(nudge.key)), ...found] });
    }, QUIET_MS);
  });
}
