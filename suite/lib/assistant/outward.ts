import type { Knotwork } from "@jfrusher/knotwork";
import { checklist } from "@/lib/checklist/checklist";
import { daysUntil, hhmm, longDate } from "@/lib/dates";
import { dietaryLabel, dietaryNeeds } from "@/lib/model/dietary";
import { dayPlaces, personName, readCrew, readGuests } from "@/lib/model/slices";
import { money } from "@/lib/money/money";
import type { ActionPlan, Step } from "./actions";
import { calendar, call, message } from "./reach";
import { cashIn } from "@/lib/money/pounds";

/**
 * Plans that reach people outside Knotwork: every supplier the final details,
 * every helper their part of the day, and the two of them a date to plan
 * together. Written here from the wedding, each message ready in the person's
 * own email, messages, WhatsApp or calendar, for them to send.
 */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How the couple sign what they send. */
export function signature(doc: Knotwork): string {
  return doc.event.coupleNames.trim() || doc.event.partners.filter((name) => name.trim()).join(" & ") || "Us";
}

/** " on 1 June 2028 at The Barn", as far as it is known, to follow a word. */
function when(doc: Knotwork): string {
  return [doc.event.date ? ` on ${longDate(doc.event.date)}` : "", doc.event.venueName.trim() ? ` at ${doc.event.venueName.trim()}` : ""].join("");
}

/** A job on the day as a line: "14:00–15:00 Ceremony (St Mary's): Hand out the orders of service". */
function dayLine(doc: Knotwork, job: { blockId: string | null; label: string }): string | null {
  const place = job.blockId ? dayPlaces(doc).get(job.blockId) : undefined;
  if (!place) return null;
  return `${hhmm(place.startMin)}–${hhmm(place.endMin)} ${place.label}${place.location ? ` (${place.location})` : ""}: ${job.label}`;
}

/** Every supplier the final numbers and their part of the day, and when they confirmed; the caterer the dietary needs too. */
export function supplierDesk(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const cash = cashIn(doc.event);
  const crew = readCrew(doc);
  const accounts = money(crew);
  const suppliers = accounts.suppliers.map((s) => s.team).filter((team) => !leave.has(team.id));
  if (suppliers.length === 0) return null;

  const guests = Object.values(readGuests(doc));
  const yes = guests.filter((g) => g.rsvpStatus === "confirmed").length;
  const waiting = guests.filter((g) => g.rsvpStatus === "pending").length;
  const needs = new Map<string, number>();
  // Among the confirmed, as the guest count is: a supplier plans for who is coming.
  const each = guests.filter((g) => g.rsvpStatus === "confirmed").map(dietaryNeeds);
  for (const key of each.flat()) needs.set(key, (needs.get(key) ?? 0) + 1);
  const twice = each.some((own) => own.length > 1) ? " (some guests have more than one)" : "";
  const dietary = [...needs].map(([key, n]) => `${n} ${dietaryLabel(key).toLowerCase()}`).join(", ") + twice;
  const sign = signature(doc);

  const letter = (team: (typeof suppliers)[number]) => {
    // Health data: only to the caterer, or a team added by hand, whose trade nothing records.
    const feeds = team.tag === null || /cater/i.test(team.tag);
    const theirs = crew.jobs.filter((job) => job.teamId === team.id).flatMap((job) => dayLine(doc, job) ?? []);
    const owed = accounts.toPay.filter((p) => p.teamId === team.id);
    return [
      `Hi ${team.name},`,
      "",
      `Here are the final details for our wedding${when(doc)}.`,
      "",
      `- Guests: ${yes} confirmed${waiting ? `, ${waiting} still to reply` : ""}`,
      feeds && dietary ? `- Dietary needs: ${dietary}` : "",
      ...(theirs.length ? ["- Your part of the day:", ...theirs.map((line) => `  - ${line}`)] : []),
      ...owed.map((p) => `- ${p.kind === "deposit" ? "Deposit" : "Balance"} of ${cash(p.amount)}${p.dueOn ? ` due ${longDate(p.dueOn)}` : ""}`),
      "",
      "Could you let us know you have everything you need?",
      "",
      "Thank you,",
      sign,
    ]
      .filter((line, i, all) => line !== "" || all[i - 1] !== "")
      .join("\n");
  };

  const subject = `Final details for our wedding${doc.event.date ? ` on ${longDate(doc.event.date)}` : ""}`;
  const steps: Step[] = suppliers.map((team) => ({
    key: team.id,
    name: team.name,
    to: null,
    why: team.confirmedOn ? `confirmed ${longDate(team.confirmedOn)}` : "not confirmed yet",
    reach: [...message({ email: team.email, phone: team.phone }, subject, letter(team)), ...(team.phone.trim() ? [call(team.phone)] : [])],
    outgoing: { to: { kind: "team", id: team.id }, subject, body: letter(team) },
  }));
  const due = accounts.toPay.filter((p) => p.dueOn && !leave.has(p.teamId));
  return {
    id: "supplier-desk",
    kind: "copy",
    title: `Send ${plural(suppliers.length, "supplier")} the final details`,
    verb: "Copy every message",
    done: "Copied every message",
    steps,
    text: suppliers.map((team) => `To ${team.name}${team.email ? ` <${team.email}>` : ""}\n\n${letter(team)}`).join("\n\n---\n\n"),
    reach: due.length ? [calendar(due.map((p) => ({ title: `Pay ${p.team}: ${p.kind} of ${cash(p.amount)}`, date: p.dueOn })), "wedding-payments.ics")] : undefined,
  };
}

/** Every helper with a job on the day, their jobs and times, to text them. */
export function crewTexts(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const crew = readCrew(doc);
  const guests = readGuests(doc);
  const sign = signature(doc);
  const helping = crew.people
    .filter((person) => !leave.has(person.id))
    .map((person) => ({
      person,
      lines: crew.jobs
        .filter((job) => job.personIds.includes(person.id))
        .flatMap((job) => dayLine(doc, job) ?? [])
        .sort(),
    }))
    .filter(({ lines }) => lines.length > 0);
  if (helping.length === 0) return null;

  const words = (name: string, lines: string[]) =>
    [`Hi ${name.split(/\s+/)[0]},`, "", `Thank you for helping${when(doc)}. Here's your part:`, ...lines.map((line) => `- ${line}`), "", "Thank you,", sign].join("\n");
  return {
    id: "crew-texts",
    kind: "copy",
    title: `Text ${plural(helping.length, "helper")} their part of the day`,
    verb: "Copy every message",
    done: "Copied every message",
    steps: helping.map(({ person, lines }) => {
      const name = personName(person, guests);
      const guest = person.guestId ? guests[person.guestId] : undefined;
      return {
        key: person.id,
        name,
        to: null,
        why: plural(lines.length, "job"),
        reach: message({ phone: person.phone, email: guest?.email }, "Your part of our wedding day", words(name, lines)),
        outgoing: { to: { kind: "person" as const, id: person.id }, subject: "Your part of our wedding day", body: words(name, lines) },
      };
    }),
    text: helping.map(({ person, lines }) => `To ${personName(person, guests)}${person.phone ? ` (${person.phone})` : ""}\n\n${words(personName(person, guests), lines)}`).join("\n\n---\n\n"),
  };
}

const AGENDA_TASKS = 6;

/**
 * Half an hour a week, together: what they have done, the next few tasks
 * shared fairly between them, and the next date in both their calendars.
 */
export function planningDate(doc: Knotwork, leave: Set<string>, today: string): ActionPlan | null {
  const list = checklist(readCrew(doc), today);
  const tasks = [...list.overdue, ...list.comingUp, ...list.later, ...list.undated].filter((task) => !leave.has(task.id)).slice(0, AGENDA_TASKS);
  if (tasks.length === 0) return null;
  const partners = doc.event.partners.map((name) => name.trim()).filter(Boolean);
  const two = partners.length === 2 ? partners : ["One of you", "The other"];
  // Turn and turn about, soonest first, so each has as many and as urgent.
  const shared = tasks.map((task, i) => ({ task, who: two[i % 2]! }));
  const days = doc.event.date ? daysUntil(doc.event.date, today) : null;

  const sunday = new Date(`${today}T12:00:00Z`);
  sunday.setUTCDate(sunday.getUTCDate() + ((7 - sunday.getUTCDay()) % 7));
  const first = sunday.toISOString().slice(0, 10);
  const until = doc.event.date && days !== null && days > 0 ? doc.event.date : undefined;

  const due = (dueOn: string) => (!dueOn ? "no date yet" : daysUntil(dueOn, today) < 0 ? `overdue since ${longDate(dueOn)}` : `by ${longDate(dueOn)}`);
  const text = [
    "Our planning date · 30 minutes",
    "",
    `5 min · What we've done: ${plural(list.done.length, "task")} ticked off${days !== null && days > 0 ? `, ${days} days to go` : ""}.`,
    "20 min · This week's tasks, shared:",
    ...shared.map(({ task, who }) => `  - ${who}: ${task.label} (${due(task.dueOn)})`),
    "5 min · Pick next week's date, and one thing to look forward to.",
  ].join("\n");
  return {
    id: "planning-date",
    kind: "copy",
    title: `A planning date: ${plural(tasks.length, "task")} shared between you`,
    verb: "Copy the agenda",
    done: "Copied the agenda",
    steps: shared.map(({ task, who }) => ({ key: task.id, name: task.label, to: who, why: due(task.dueOn) })),
    text,
    reach: [calendar([{ title: "Our planning date", date: first, time: "19:00", minutes: 30, weeklyUntil: until, notes: text }], "planning-date.ics")],
  };
}
