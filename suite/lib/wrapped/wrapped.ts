import type { Knotwork } from "@jfrusher/knotwork";
import { longDate } from "@/lib/dates";
import { formatClock } from "@/lib/minutes";
import { isComing, readCrew, readGuests, readSeating, readShots, resolvedDay } from "@/lib/model/slices";

/** One picture of the Wrapped: a small label, one big figure, a line under it. */
export interface Slide {
  kicker: string;
  big: string;
  line: string;
  /** What the figure counts, in a few words, for the all-in-one card. */
  short: string;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The couple's wedding in a handful of numbers, from their own document.
 *
 * Counts only: no guest is named and no money is shown; the couple's own names and date appear only when `names` is true. A part the wedding
 * never used says nothing rather than "0".
 */
export function wrapped(doc: Knotwork, names: boolean): Slide[] {
  const guests = Object.values(readGuests(doc));
  const coming = guests.filter(isComing);
  const tables = Object.keys(readSeating(doc).tables).length;
  const seated = coming.filter((g) => g.assignedTableId !== null).length;
  const day = resolvedDay(doc);
  const shots = readShots(doc).sections.reduce((n, s) => n + s.shots.length, 0);
  const { people, jobs } = readCrew(doc);
  const thanked = guests.filter((g) => g.thankedOn !== "").length;
  const yes = guests.filter((g) => g.rsvpStatus === "confirmed").length;

  const { coupleNames, date } = doc.event;
  const who = names ? [coupleNames, date ? longDate(date) : ""].filter(Boolean).join(" · ") : "";
  const slides: Slide[] = [{ kicker: "Wedding wrapped", big: "We did it", line: who, short: "" }];
  if (yes > 0) slides.push({ kicker: "The guest list", big: String(yes), line: `${plural(yes, "person", "people")} said yes, from ${guests.length} invited`, short: "said yes" });
  if (tables > 0 && seated > 0) slides.push({ kicker: "The room", big: String(seated), line: `guests seated across ${tables} ${plural(tables, "table", "tables")}`, short: "seats filled" });
  if (day.length > 0) {
    const first = Math.min(...day.map((b) => b.startMin));
    const last = Math.max(...day.map((b) => b.contentEndMin));
    slides.push({ kicker: "The day", big: String(day.length), line: `${plural(day.length, "moment", "moments")}, from ${formatClock(first)} to ${formatClock(last)}`, short: plural(day.length, "moment", "moments") });
  }
  if (shots > 0) slides.push({ kicker: "The photos", big: String(shots), line: `group ${plural(shots, "shot", "shots")} on the list`, short: "group shots" });
  if (people.length > 0) slides.push({ kicker: "The helpers", big: String(people.length), line: `${plural(people.length, "person", "people")} with a job to do, across ${jobs.length} ${plural(jobs.length, "job", "jobs")}`, short: "helpers" });
  if (thanked > 0) slides.push({ kicker: "After the day", big: String(thanked), line: `thank-yous sent`, short: "thank-yous sent" });
  return [...slides, { kicker: "Plan yours", big: "Free", line: "Open-source wedding planning. No sign-up.", short: "" }];
}
