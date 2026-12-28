import type { ChapterId } from "@/lib/tour/steps";

/**
 * Show, don't tell: a part of their own wedding Charis puts in her answer, as
 * a tag the app draws with real names on the device. She names what to show;
 * the figures and names come from the wedding, never from her.
 *
 *   [[show:table:Table 3]]  who sits at one table
 *   [[show:tables]]         every table and how full
 *   [[show:money]]          the budget, what is paid and what is due
 *   [[show:day]]            the run of the day, and what is on now
 *   [[show:seat:G3]]        where a guest sits: their table, their chair lit
 *   [[show:supplier:S2]]    a supplier's card: who, when they arrive, how to reach them
 *   [[show:helper:P1]]      one helper's jobs on the day, with the times
 *   [[show:box:3]]          one box: where it goes, who brings it, what is in it
 *   [[show:diet:vegan]]     the guests with one dietary need and their tables
 *   [[show:ceremony]]       who walks, in order, with their music
 *   [[show:tasks]]          open checklist tasks, to tick off, hand out or date
 *   [[show:waiting]]        who has not replied, by household, with a reminder each
 *   [[show:household:G3]]   everyone in that guest's household
 *   [[show:job:J2]]         one job on the day, who has it and what goes with it
 *   [[show:photos]]         the group photos, and which are still to take
 *   [[show:setup:T1]]       one way their tables are laid, drawn, with how many of each thing
 *   [[show:guide:seating]]  a walk round one part of the app, on the page itself
 */
export type Show =
  | { kind: "table"; label: string }
  | { kind: "seat" | "supplier" | "helper" | "household" | "job" | "setup"; code: string }
  | { kind: "box"; number: number }
  | { kind: "diet"; key: string }
  | { kind: "guide"; id: ChapterId }
  | { kind: "tables" | "money" | "day" | "ceremony" | "tasks" | "waiting" | "photos" };

/** The most shown in one answer: past two, it is a page, not an answer. */
const MOST = 2;

export function showsIn(text: string): Show[] {
  const shows: Show[] = [];
  for (const [, what, label, seat, supplier, helper, box, diet, household, job, setup, guide] of text.matchAll(
    /\[\[show:(table:([^\]|]+)|seat:(G\d+)|supplier:(S\d+)|helper:([GP]\d+)|box:(\d+)|diet:([a-z][a-z-]*)|household:(G\d+)|job:(J\d+)|setup:(T\d+)|guide:(shell|guests|seating|timeline|place-cards|delegation|group-shots|order-of-service)|tables|money|day|ceremony|tasks|waiting|photos)\]\]/g,
  )) {
    if (label) shows.push({ kind: "table", label: label.trim() });
    else if (seat) shows.push({ kind: "seat", code: seat });
    else if (supplier) shows.push({ kind: "supplier", code: supplier });
    else if (helper) shows.push({ kind: "helper", code: helper });
    else if (box) shows.push({ kind: "box", number: Number(box) });
    else if (diet) shows.push({ kind: "diet", key: diet });
    else if (household) shows.push({ kind: "household", code: household });
    else if (job) shows.push({ kind: "job", code: job });
    else if (setup) shows.push({ kind: "setup", code: setup });
    else if (guide) shows.push({ kind: "guide", id: guide as ChapterId });
    else shows.push({ kind: what as "tables" | "money" | "day" | "ceremony" | "tasks" | "waiting" | "photos" });
  }
  return shows.slice(0, MOST);
}
