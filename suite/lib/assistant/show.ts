/**
 * Show, don't tell: a part of their own wedding Charis puts in her answer, as
 * a tag the app draws with real names on the device. She names what to show;
 * the figures and names come from the wedding, never from her.
 *
 *   [[show:table:Table 3]]  who sits at one table
 *   [[show:tables]]         every table and how full
 *   [[show:money]]          the budget, what is paid and what is due
 *   [[show:day]]            the run of the day, and what is on now
 */
export type Show = { kind: "table"; label: string } | { kind: "tables" | "money" | "day" };

/** The most shown in one answer: past two, it is a page, not an answer. */
const MOST = 2;

export function showsIn(text: string): Show[] {
  const shows: Show[] = [];
  for (const [, what, label] of text.matchAll(/\[\[show:(table:([^\]|]+)|tables|money|day)\]\]/g)) {
    shows.push(label ? { kind: "table", label: label.trim() } : { kind: what as "tables" | "money" | "day" });
  }
  return shows.slice(0, MOST);
}
