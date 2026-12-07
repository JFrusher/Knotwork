import { mergeSlice, migrate, type Knotwork, type SliceName } from "@jfrusher/knotwork";
import { hhmm } from "@/lib/dates";
import { addTask } from "@/lib/model/crewActions";
import { seatGuests } from "@/lib/guests/edit";
import { dayPlaces, guestName, isComing, readBar, readBoxes, readCeremony, readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";
import type { Area } from "@/lib/assistant/allow";

/**
 * Nudges: what one change means elsewhere in the wedding, noticed here and
 * never by a model. Each rule compares the wedding before a burst of edits
 * with after it, and says what follows: tasks for the Checklist, and yes-or-no
 * questions whose yes changes another tool. Nothing is written until Apply,
 * and Apply is one undo.
 */

export interface Question {
  ask: string;
  /** The area the yes changes, for Charis's permissions. */
  area: Area;
  /** What yes writes, from the wedding as it is by then. */
  write: (doc: Knotwork) => Array<[SliceName, unknown]>;
}

export interface Nudge {
  /** The rule and what it is about: the same change waits in the queue once. */
  key: string;
  /** What it watched, for Charis's permissions. */
  area: Area;
  title: string;
  tasks: string[];
  questions: Question[];
  /** What to ask Charis, only if the person taps for it. */
  ask: string;
}

type Rule = (before: Knotwork, after: Knotwork) => Nudge[];

const MAX_TASKS = 6;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── Guests ───────────────────────────────────────────────────────────────────

/** Someone who was coming can't: their seat, and the photos they were in. */
const declined: Rule = (before, after) => {
  const was = readGuests(before);
  const seating = readSeating(after);
  const shots = readShots(after);
  return Object.values(readGuests(after))
    .filter((guest) => guest.rsvpStatus === "declined" && was[guest.id] && was[guest.id]!.rsvpStatus !== "declined")
    .map((guest) => {
      const name = guestName(guest);
      const table = guest.assignedTableId ? seating.tables[guest.assignedTableId] : undefined;
      const inShots = shots.sections.some((section) => section.shots.some((shot) => shot.members.some((m) => m.kind === "guest" && m.ref === guest.id)));
      const questions: Question[] = [];
      if (table)
        questions.push({
          ask: `Free ${name}'s seat at ${table.label}?`,
          area: "seating",
          write: (doc) => {
            const next = seatGuests({ guests: doc.guests as Record<string, unknown>, seating: doc.seating as Record<string, unknown> }, [guest.id], null);
            return [
              ["guests", next.guests],
              ["seating", next.seating],
            ];
          },
        });
      if (inShots)
        questions.push({
          ask: `Take ${name} out of the group shots?`,
          area: "day",
          write: (doc) => {
            const now = readShots(doc);
            const sections = now.sections.map((section) => ({
              ...section,
              shots: section.shots.map((shot) => ({ ...shot, members: shot.members.filter((m) => !(m.kind === "guest" && m.ref === guest.id)) })),
            }));
            return [["shots", { ...now, sections }]];
          },
        });
      return {
        key: `declined:${guest.id}`,
        area: "guests" as const,
        title: `${name} can't come`,
        tasks: guest.dietary ? [`Tell the caterer ${name} is no longer coming`] : [],
        questions,
        ask: `${name} can't come now. What else should I change?`,
      };
    })
    .filter((nudge) => nudge.tasks.length + nudge.questions.length > 0);
};

/** A dietary need written down for someone coming: the caterer has to hear it. */
const dietary: Rule = (before, after) => {
  const was = readGuests(before);
  return Object.values(readGuests(after))
    .filter((guest) => guest.dietary && isComing(guest) && was[guest.id] && !was[guest.id]!.dietary)
    .map((guest) => {
      const name = guestName(guest);
      return {
        key: `dietary:${guest.id}:${guest.dietary}`,
        area: "guests" as const,
        title: `${name} has a dietary need`,
        tasks: [`Tell the caterer about ${name}'s dietary need`],
        questions: [],
        ask: `What should the caterer know about ${name}'s dietary need?`,
      };
    });
};

// ── Seating ──────────────────────────────────────────────────────────────────

/** A table with more guests than seats, made so by this change. */
const overfull: Rule = (before, after) => {
  const seated = (doc: Knotwork, id: string) => (readSeating(doc).tables[id]?.assignedGuestIds ?? []).filter(Boolean).length;
  const was = readSeating(before).tables;
  return Object.values(readSeating(after).tables)
    .filter((table) => seated(after, table.id) > table.capacity && !(was[table.id] && seated(before, table.id) > was[table.id]!.capacity))
    .map((table) => {
      const need = seated(after, table.id);
      return {
        key: `overfull:${table.id}:${need}`,
        area: "seating" as const,
        title: `${table.label} has ${need} guests for ${table.capacity} seats`,
        tasks: [],
        questions: [
          {
            ask: `Give ${table.label} ${need} seats?`,
            area: "seating" as const,
            write: (doc) => {
              const now = readSeating(doc);
              return [["seating", { ...now, tables: { ...now.tables, [table.id]: { ...now.tables[table.id]!, capacity: need } } }]];
            },
          },
        ],
        ask: `${table.label} is over by ${need - table.capacity}. Who could move?`,
      };
    });
};

// ── The day: Timeline, Ceremony, Boxes ───────────────────────────────────────

/** Moments that start at a new time: everyone with a job in them, and the officiant, need telling. */
const moved: Rule = (before, after) => {
  const was = dayPlaces(before);
  const now = dayPlaces(after);
  const shifted = [...now].filter(([id, place]) => was.has(id) && was.get(id)!.startMin !== place.startMin);
  if (shifted.length === 0) return [];
  const crew = readCrew(after);
  const ceremony = readCeremony(after);
  const tell = new Map<string, string[]>();
  for (const [id, place] of shifted) {
    const at = `${place.label} at ${hhmm(place.startMin)}`;
    for (const job of crew.jobs.filter((j) => j.blockId === id)) {
      const who = [
        ...job.personIds.map((pid) => crew.people.find((p) => p.id === pid)?.name),
        crew.teams.find((t) => t.id === job.teamId)?.name,
      ].filter((n): n is string => Boolean(n));
      for (const name of who) tell.set(name, [...new Set([...(tell.get(name) ?? []), at])]);
    }
    if (ceremony.blockId === id) {
      const name = ceremony.officiant.split(",")[0]!.trim() || "the officiant";
      tell.set(name, [...new Set([...(tell.get(name) ?? []), at])]);
    }
  }
  const [firstId, first] = shifted[0]!;
  const title =
    shifted.length === 1
      ? `${first.label} now starts at ${hhmm(first.startMin)}`
      : `${first.label} and ${plural(shifted.length - 1, "moment")} after it moved`;
  const nudges: Nudge[] = [
    {
      key: `moved:${shifted.map(([id, place]) => `${id}@${place.startMin}`).join(",")}`,
      area: "day",
      title,
      tasks: [...tell].slice(0, MAX_TASKS).map(([name, times]) => `Tell ${name}: ${times.join(", ")}`),
      questions: [],
      ask: `I moved ${was.get(firstId)!.label} from ${hhmm(was.get(firstId)!.startMin)} to ${hhmm(first.startMin)}. What else does that change?`,
    },
  ];
  return nudges.filter((nudge) => nudge.tasks.length > 0);
};

/** An officiant named for the first time: they need the order of service and the time. */
const officiant: Rule = (before, after) => {
  const name = readCeremony(after).officiant.trim();
  if (!name || readCeremony(before).officiant.trim()) return [];
  const short = name.split(",")[0]!.trim();
  return [
    {
      key: `officiant:${name}`,
      area: "day",
      title: `${short} will lead the ceremony`,
      tasks: [`Confirm the ceremony time and place with ${short}`, `Send ${short} the order of service`],
      questions: [],
      ask: `What should I agree with ${short} before the ceremony?`,
    },
  ];
};

/** A new box nobody is bringing. */
const box: Rule = (before, after) => {
  const was = new Set(readBoxes(before).boxes.map((b) => b.id));
  return readBoxes(after)
    .boxes.filter((b) => !was.has(b.id) && b.personIds.length === 0)
    .map((b) => ({
      key: `box:${b.id}`,
      area: "day" as const,
      title: `Box ${b.number}${b.name ? `, ${b.name},` : ""} has nobody to bring it`,
      tasks: [`Choose who brings Box ${b.number}${b.name ? ` (${b.name})` : ""}`],
      questions: [],
      ask: `Who should bring Box ${b.number}?`,
    }));
};

// ── Money: suppliers and the Bar ─────────────────────────────────────────────

/** A supplier's cost agreed: the deposit to pay, and when the rest is due. */
const agreed: Rule = (before, after) => {
  const was = new Map(readCrew(before).teams.map((t) => [t.id, t]));
  return readCrew(after)
    .teams.filter((team) => team.cost !== null && was.has(team.id) && was.get(team.id)!.cost === null)
    .map((team) => ({
      key: `agreed:${team.id}`,
      area: "money" as const,
      title: `${team.name}: cost agreed`,
      tasks: [
        ...(team.deposit && !team.depositPaidOn ? [`Pay ${team.name}'s deposit`] : []),
        ...(!team.balanceDueOn ? [`Ask ${team.name} when the balance is due`] : []),
      ],
      questions: [],
      ask: `What should I check with ${team.name} now the cost is agreed?`,
    }))
    .filter((nudge) => nudge.tasks.length > 0);
};

/** The drinks were sized by a number typed in, and the guest list has moved away from it. */
const drinks: Rule = (before, after) => {
  const bar = readBar(after);
  if (bar.people === null) return [];
  const coming = (doc: Knotwork) => Object.values(readGuests(doc)).filter(isComing).length;
  const now = coming(after);
  if (now === coming(before) || now === bar.people) return [];
  return [
    {
      key: `drinks:${now}`,
      area: "money",
      title: `${plural(now, "guest")} coming; the drinks are for ${bar.people}`,
      tasks: [],
      questions: [
        {
          ask: `Size the drinks for the ${now} coming, and follow the guest list from now on?`,
          area: "money",
          write: (doc) => [["bar", { ...readBar(doc), people: null }]],
        },
      ],
      ask: `The guest list is at ${now} and the drinks at ${bar.people}. Which is right?`,
    },
  ];
};

export const RULES: Rule[] = [declined, dietary, overfull, moved, officiant, box, agreed, drinks];

export function nudgesFor(before: Knotwork, after: Knotwork): Nudge[] {
  return RULES.flatMap((rule) => rule(before, after));
}

/**
 * What Apply writes: the questions answered yes, one after another, then the
 * tasks kept, on the Checklist. Every slice touched, once, for one undo.
 */
export function applyNudge(raw: Record<string, unknown>, nudge: Nudge, keep: { tasks: string[]; yes: Question[] }): Array<[SliceName, unknown]> {
  let now = raw;
  const touched = new Set<SliceName>();
  for (const question of keep.yes) {
    for (const [slice, value] of question.write(migrate(now))) {
      now = mergeSlice(now, slice, value);
      touched.add(slice);
    }
  }
  if (keep.tasks.length) {
    const crew = keep.tasks.reduce((sofar, label) => addTask(sofar, label), readCrew(migrate(now)));
    now = mergeSlice(now, "crew", crew);
    touched.add("crew");
  }
  return [...touched].map((slice) => [slice, now[slice]]);
}
