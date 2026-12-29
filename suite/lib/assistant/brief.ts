import type { Knotwork } from "@jfrusher/knotwork";
import { daysUntil, longDate } from "@/lib/dates";
import { checklist } from "@/lib/checklist/checklist";
import { money } from "@/lib/money/money";
import { readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { groupingReport } from "@/lib/seating/grouping";
import { readRsvp } from "@/lib/rsvp/settings";
import { aloneAtTables, planAction } from "./actions";
import type { SkillId } from "./skills";
import { dining } from "@/lib/rsvp/dining";
import { cashIn } from "@/lib/money/pounds";

/**
 * What Charis says when you open her: how long to go, then the few things that
 * matter today, good news first. Worked out here from the wedding, with no
 * model and nothing sent, so it is there the moment she opens.
 */
export interface Moment {
  tone: "celebrate" | "nudge";
  /** Shown: may name people and suppliers, as it never leaves the device. */
  text: string;
  /** Asked of Charis on a tap, with the skill for it. Never names anyone. */
  ask: string;
  skill: SkillId;
}

export interface Brief {
  /** "162 days to go.", or "" with no date set. */
  headline: string;
  moments: Moment[];
}

const MILESTONES = new Set([365, 200, 100, 50, 30, 14, 7]);
const SHOWN = 3;
const SOON_DAYS = 30;
const PHOTOS_DAYS = 60;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function brief(doc: Knotwork, today: string): Brief {
  const cash = cashIn(doc.event);
  const days = doc.event.date ? daysUntil(doc.event.date, today) : null;
  const headline =
    days === null ? "" : days > 1 ? `${days} days to go.` : days === 1 ? "Tomorrow's the day." : days === 0 ? "Today's the day." : "";
  if (days === 0) {
    return {
      headline,
      moments: [
        { tone: "celebrate", text: "I've got the run of the day. Ask me what's on, any time.", ask: "What's happening now, and what's next?", skill: "day" },
      ],
    };
  }
  if (days !== null && days < 0) return { headline, moments: [] };

  const guests = Object.values(readGuests(doc));
  const waiting = guests.filter((guest) => guest.rsvpStatus === "pending").length;
  const tables = Object.keys(readSeating(doc).tables).length;
  const dined = dining(doc);
  const unseated = dined.filter((guest) => guest.assignedTableId === null).length;
  const crew = readCrew(doc);
  const tasks = checklist(crew, today);
  const due = money(crew).toPay.find((payment) => payment.dueOn !== "" && daysUntil(payment.dueOn, today) <= SOON_DAYS);
  const lonely = aloneAtTables(doc);
  const alone = lonely.length;
  // Nudge only about those Charis can move: when every table with their people is full, a reminder could never be cleared.
  // A guest swapped out to make room is not one of them.
  const movable = planAction("keep-company", doc)?.steps.filter((step) => step.to && lonely.some((g) => g.id === step.guestId)).length ?? 0;

  const good: Moment[] = [];
  if (days !== null && MILESTONES.has(days)) {
    good.push({ tone: "celebrate", text: `${days} days. A milestone worth a moment.`, ask: "What have we done so far, and what's left?", skill: "talk" });
  }
  if (guests.length > 0 && waiting === 0) {
    good.push({ tone: "celebrate", text: "Every guest has replied.", ask: "Who's coming, in numbers?", skill: "guests" });
  }
  if (tables > 0 && dined.length > 0 && unseated === 0 && alone === 0) {
    good.push({ tone: "celebrate", text: "Everyone coming has a seat with people they know.", ask: "Is the seating plan finished?", skill: "seating" });
  }

  const todo: Moment[] = [];
  if (tasks.overdue.length > 0) {
    const first = tasks.overdue[0]!.label;
    todo.push({
      tone: "nudge",
      text: tasks.overdue.length === 1 ? `“${first}” is overdue.` : `${plural(tasks.overdue.length, "task")} overdue, starting with “${first}”.`,
      ask: "What's overdue, and what should I do first?",
      skill: "talk",
    });
  }
  if (due) {
    todo.push({
      tone: "nudge",
      text: `${cash(due.amount)} to ${due.team} is due ${daysUntil(due.dueOn, today) < 0 ? "already" : `by ${longDate(due.dueOn)}`}.`,
      ask: "What payments are coming up?",
      skill: "money",
    });
  }
  if (tables > 0 && unseated > 0) {
    // With a plan under way: seating them moves nobody already seated.
    todo.push(
      unseated < dined.length
        ? { tone: "nudge", text: `${plural(unseated, "guest")} ${unseated === 1 ? "has" : "have"} no seat yet.`, ask: "Seat the new guests", skill: "seating" }
        : { tone: "nudge", text: `${plural(unseated, "guest")} still ${unseated === 1 ? "needs" : "need"} a table.`, ask: "Who's still without a table?", skill: "seating" },
    );
  }
  if (movable > 0) {
    todo.push({
      tone: "nudge",
      text: `${plural(movable, "guest")} ${movable === 1 ? "knows" : "know"} nobody at their table.`,
      ask: "Who might feel alone at their table?",
      skill: "seating",
    });
  }
  if (waiting > 0) {
    todo.push({ tone: "nudge", text: `${plural(waiting, "guest")} yet to reply.`, ask: "Write a nudge for the guests who haven't replied", skill: "chase" });
    if (Object.keys(readRsvp(doc).links).length === 0) {
      todo.push({ tone: "nudge", text: "No reply link yet, so replies are typed in by hand.", ask: "How can my guests reply online?", skill: "guests" });
    }
  }
  // Said only once it matters: close enough to the day that somebody has to think about photos.
  if (days !== null && days <= PHOTOS_DAYS && !hiddenToolIds(doc).has("group-shots") && readShots(doc).sections.every((section) => section.shots.length === 0)) {
    todo.push({ tone: "nudge", text: "No group photos listed yet.", ask: "Which group photos should we plan?", skill: "talk" });
  }
  // Last: it matters, but not more than what is due, unseated or unanswered.
  const ungrouped = groupingReport(doc).find((finding) => finding.kind === "ungrouped");
  if (ungrouped) {
    const n = ungrouped.guestIds.length;
    todo.push({ tone: "nudge", text: `${plural(n, "guest")} ${n === 1 ? "is" : "are"} in no group yet.`, ask: "Help me finish grouping my guests", skill: "guests" });
  }

  // One piece of good news, then what needs doing.
  return { headline, moments: [...good.slice(0, 1), ...todo].slice(0, SHOWN) };
}
