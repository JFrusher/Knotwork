import { create } from "zustand";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { summarise } from "@/lib/model/content";
import type { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/**
 * "We've improved this page", said on a changed page until the person closes
 * it. Only to someone who already used the page: a newcomer has nothing to
 * compare it with. A newly changed page is one more entry here.
 */
export const NOTES = [
  {
    // Stored in the browser, so never renamed; a second redesign of a page needs a new one.
    id: "guests-2026-12",
    path: "/guests",
    title: "We’ve improved the Guests page",
    body: "Your guests are all still here. Tell us if you like it.",
    used: (raw: Record<string, unknown>) => summarise(raw).guests > 0,
  },
];

export const CHANGED_PREFIX = "knotwork.changed.";
const keyOf = (id: string) => CHANGED_PREFIX + id;

export const useChangedNotes = create<{ due: string[]; dismiss: (id: string) => void }>()((set) => ({
  due: [],
  dismiss: (id) => {
    localStorage.setItem(keyOf(id), "done");
    set((s) => ({ due: s.due.filter((other) => other !== id) }));
  },
}));

/**
 * Decides, once in each browser, who had used a page before it changed. Called
 * when the wedding has loaded and met the account's copy, and not while that
 * copy could not be read.
 *
 * shortcut: a browser knows only itself, so a returning couple on a new one is
 * usually taken for new. Compare the wedding's age with the change's date if
 * that ever matters.
 */
export function settleChangedNotes(state: ReturnType<typeof useKnotworkStore.getState>): void {
  const { status, cloudStatus, cloudUnstarted, raw } = state;
  if (status !== "ready" || cloudUnstarted || cloudStatus === "syncing" || cloudStatus === "choosing" || cloudStatus === "error") return;
  if (isExampleWedding(raw)) return;
  const due = NOTES.filter(({ id, used }) => {
    const kept = localStorage.getItem(keyOf(id)) ?? (used(raw) ? "due" : "done");
    localStorage.setItem(keyOf(id), kept);
    return kept === "due";
  }).map(({ id }) => id);
  useChangedNotes.setState({ due });
}
