import type { Knotwork } from "@jfrusher/knotwork";
import { longDate, todayIso } from "@/lib/dates";
import { checklist } from "@/lib/checklist/checklist";
import { readTally } from "@/lib/tally/tally";
import { formatClock } from "@/lib/minutes";
import { isComing, readCrew, readGuests, readSeating, readShots, resolvedDay } from "@/lib/model/slices";

/** One picture of the Wrapped: a small label, one big figure, a line under it. */
export interface Slide {
  kicker: string;
  big: string;
  line: string;
  /** What the figure counts, in a few words, for the all-in-one card. */
  short: string;
  /** What the couple's own use adds up to, as against what the wedding holds. */
  personal?: boolean;
}

/** The tools' names as the couple knows them, by the place their time is counted under. */
const PLACES: Record<string, string> = {
  guests: "Guests",
  seating: "Seating",
  stationery: "Stationery",
  timeline: "the Timeline",
  delegation: "Delegation",
  "group-shots": "Group shots",
  website: "the Website",
  ceremony: "the Ceremony",
  boxes: "Boxes",
  bar: "the Bar",
  money: "Money",
  checklist: "the Checklist",
  binder: "the Binder",
};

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
  const done = checklist(readCrew(doc), todayIso()).done.length;
  const thanked = guests.filter((g) => g.thankedOn !== "").length;
  const yes = guests.filter((g) => g.rsvpStatus === "confirmed").length;

  const { coupleNames, date } = doc.event;
  const who = names ? [coupleNames, date ? longDate(date) : ""].filter(Boolean).join(" · ") : "";
  const slides: Slide[] = [{ kicker: "Wedding wrapped", big: "We did it", line: who, short: "" }, ...personal(doc)];
  if (yes > 0) slides.push({ kicker: "The guest list", big: String(yes), line: `${plural(yes, "person", "people")} said yes, from ${guests.length} invited`, short: "said yes" });
  if (tables > 0 && seated > 0) slides.push({ kicker: "The room", big: String(seated), line: `guests seated across ${tables} ${plural(tables, "table", "tables")}`, short: "seats filled" });
  if (day.length > 0) {
    const first = Math.min(...day.map((b) => b.startMin));
    const last = Math.max(...day.map((b) => b.contentEndMin));
    slides.push({ kicker: "The day", big: String(day.length), line: `${plural(day.length, "moment", "moments")}, from ${formatClock(first)} to ${formatClock(last)}`, short: plural(day.length, "moment", "moments") });
  }
  if (shots > 0) slides.push({ kicker: "The photos", big: String(shots), line: `group ${plural(shots, "shot", "shots")} on the list`, short: "group shots" });
  if (people.length > 0) slides.push({ kicker: "The helpers", big: String(people.length), line: `${plural(people.length, "person", "people")} with a job to do, across ${jobs.length} ${plural(jobs.length, "job", "jobs")}`, short: "helpers" });
  if (done > 0) slides.push({ kicker: "Ticked off", big: String(done), line: "things ticked off the list", short: "things done" });
  if (thanked > 0) slides.push({ kicker: "After the day", big: String(thanked), line: `thank-yous sent`, short: "thank-yous sent" });
  return [...slides, { kicker: "Plan yours", big: "Free", line: "Open-source wedding planning. No sign-up.", short: "" }];
}

/** The cute ones: what the couple's own use of Knotwork adds up to. Each says nothing until there is enough to say. */
function personal(doc: Knotwork): Slide[] {
  const t = readTally(doc);
  const out: Slide[] = [];

  const [place, minutes] = Object.entries(t.minutes)
    .filter(([key]) => key in PLACES)
    .sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (minutes >= 30) {
    const hours = minutes / 60;
    const big = hours >= 10 ? String(Math.round(hours)) : hours >= 1 ? hours.toFixed(1).replace(/\.0$/, "") : String(Math.round(minutes));
    const unit = hours >= 1 ? plural(Number(big), "hour", "hours") : plural(Number(big), "minute", "minutes");
    out.push({ kicker: "Your happy place", big, line: `${unit} in ${PLACES[place]}, where you spent the most time`, short: `${unit} in ${PLACES[place]}`, personal: true });
  }
  if (t.days.length >= 2) out.push({ kicker: "Showing up", big: String(t.days.length), line: "different days spent planning", short: "days planning", personal: true });

  const moves = Object.values(t.moves);
  const total = moves.reduce((a, b) => a + b, 0);
  if (total > 0) {
    const most = Math.max(...moves);
    out.push({ kicker: "Changed your mind", big: String(total), line: `${plural(total, "time", "times")} a guest changed table${most > 1 ? `. One moved ${most} times` : ""}`, short: "table changes", personal: true });
  }
  if (t.plans >= 2) out.push({ kicker: "Back to the drawing board", big: String(t.plans), line: "versions of the seating plan saved", short: "plan versions", personal: true });

  const active = t.byHour.reduce((a, b) => a + b, 0);
  if (active >= 60) {
    const share = (hours: number[]) => hours.reduce((a, h) => a + t.byHour[h]!, 0) / active;
    const night = share([21, 22, 23, 0, 1, 2, 3, 4]);
    const early = share([5, 6, 7, 8]);
    if (night >= 0.3) out.push({ kicker: "Night owl", big: `${Math.round(night * 100)}%`, line: "of your planning happened after 9pm", short: "after 9pm", personal: true });
    else if (early >= 0.3) out.push({ kicker: "Early bird", big: `${Math.round(early * 100)}%`, line: "of your planning happened before 9am", short: "before 9am", personal: true });
  }
  if (t.undos >= 5) out.push({ kicker: "Oops", big: String(t.undos), line: `times you pressed undo`, short: "undos", personal: true });
  return out;
}
