import type { ReactNode } from "react";
import { longDate, todayIso } from "@/lib/dates";
import type { Words } from "@/lib/words/words";

/**
 * A seat finder the couple keep for the day: shut on any other date by the guest's own clock.
 * A courtesy on the page, not a lock: the link's key is already in the guest's browser.
 * shortcut: a page left open over midnight opens on its next reload.
 */
export function SeatsOnDay({ onDay, date, words, children }: { onDay: boolean | undefined; date: string; words: Words; children: ReactNode }) {
  if (!onDay || date === todayIso()) return children;
  return <p className="text-center text-slate">You can search for your seat here on {date ? longDate(date, words) : "the day"}.</p>;
}
