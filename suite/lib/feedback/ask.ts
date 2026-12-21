import { create } from "zustand";
import type { Feedback } from "./schema";

/**
 * Asking for feedback where something has gone wrong, so a problem nobody
 * reported does not stay unseen. Once per person per 30 days, closed or not:
 * a dialog that comes back is a dialog to be rid of.
 */

const ASKED_KEY = "knotwork.feedback.askedAt";
const DAYS_BETWEEN_ASKS = 30;

export interface Ask {
  heading: string;
  topic: Feedback["topic"];
}

/** What each moment says. */
export const ASKS = {
  "signin-slow": { heading: "Is signing in taking too long?", topic: "problem" },
  "signin-failed": { heading: "Trouble signing in?", topic: "problem" },
  "save-failed": { heading: "Your wedding did not save. What happened?", topic: "problem" },
} as const satisfies Record<string, Ask>;

export type AskReason = keyof typeof ASKS;

/** Whether the last ask, if any, was long enough ago. `askedAt` is an ISO time. */
export function mayAsk(askedAt: string | null, now: number): boolean {
  return askedAt === null || now - Date.parse(askedAt) >= DAYS_BETWEEN_ASKS * 86_400_000;
}

interface FeedbackAsk {
  asking: Ask | null;
  ask: (reason: AskReason) => void;
  close: () => void;
}

export const useFeedbackAsk = create<FeedbackAsk>()((set, get) => ({
  asking: null,
  ask: (reason) => {
    // The footer's box may already be open, and a second would repeat its heading's id.
    if (get().asking || document.getElementById("feedback-title") || !mayAsk(localStorage.getItem(ASKED_KEY), Date.now())) return;
    localStorage.setItem(ASKED_KEY, new Date().toISOString());
    set({ asking: ASKS[reason] });
  },
  close: () => set({ asking: null }),
}));
