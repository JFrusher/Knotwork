import type { Knotwork } from "@jfrusher/knotwork";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { daysUntil, hhmm, todayIso } from "@/lib/dates";
import { readiness } from "@/lib/model/readiness";
import { dayPlaces, guestName, isComing, readBoxes, readCast, readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";
import { coming as comingTo, resolveMembers } from "@/lib/cast/resolve";
import { SLOT_LABELS, viewLinks } from "@/lib/model/jobLinks";
import type { Job } from "@/lib/model/types";
import { withoutContacts } from "./guard";
import { checklist } from "@/lib/checklist/checklist";
import { wordsOf } from "@/lib/words/words";
import { money } from "@/lib/money/money";
import { drinksEstimate } from "@/lib/money/drinks";
import { seatingFacts, type SeatingFacts } from "@/lib/seating/facts";
import { aloneAtTables, coupleGuests, offers, type ActionId } from "./actions";
import { laidSent, type LaidSent } from "./lay";
import { siteSent, type SiteSent } from "./site";
import { styleSent, type StyleSent } from "./style";
import { matcher, redact, type Matcher, type Named } from "./mentions";
import { readNotes } from "./notes";
import { readEvents, readRsvp } from "@/lib/rsvp/settings";
import { walkingOrder } from "@/lib/binder/binder";
import { dining, eveningOnly } from "@/lib/rsvp/dining";
import { dietaryNeeds } from "@/lib/model/dietary";

/**
 * What the assistant is told about the wedding, and the key to read its answers.
 *
 * Built in the browser, so personal data never reaches Knotwork's server, let
 * alone the model. Two rules make that hold:
 *
 * - An allowlist. Every field sent is named below; nothing is spread from a
 *   slice, because the readers keep fields they have no opinion about and an
 *   imported column could be anything.
 * - Pseudonyms. Every guest and crew member is a code (`G3`, `P2`). `names`
 *   maps them back, and never leaves the device.
 *
 * shortcut: free text the couple wrote themselves (table labels, group names,
 * checklist tasks, the day's blocks, jobs and places, notes for Charis, and the `readiness()`
 * messages built from them) is sent with known names swapped for codes. A name that is on no list, typed into a label, still
 * gets through. The server's `contactDetails` check catches emails, phones,
 * links and postcodes; it cannot catch a bare name. A group photo's typed-in
 * members are such text too. Upgrade if a label field is ever found carrying them in practice.
 */
export interface AssistantContext {
  /** Sent to the model. */
  wedding: {
    date: string;
    daysUntil: number | null;
    /** Today and the time where the couple are: on the day, what is happening now. */
    now: { date: string; time: string };
    venue: string;
    /** Which English the couple read: their own choice, else their browser's. */
    english: "UK" | "US";
    /** The two getting married, as codes. */
    couple: string[];
    /** The guest list in figures: enough for most questions without the list itself. */
    /** Worked out here, exactly: the model reads totals rather than counting rows, which it gets wrong. */
    counts: { guests: number; yes: number; no: number; waiting: number; eveningOnly: number; seated: number; dietary: Record<string, number>; dietaryYes: Record<string, number>; rsvp: { links: number; answeredOnline: number; events: Array<{ name: string; yes: number; no: number }> }; tables: number; seats: number };
    /** One row per guest, in `GUEST_COLUMNS` order: a table, not repeated keys, as it is the biggest thing sent. */
    guests: { columns: typeof GUEST_COLUMNS; rows: Array<[string, string, string, string, string | null, string | null, string | null, string | null, string | null]> };
    tables: Array<{ label: string; capacity: number; seated: number; designation: string | null }>;
    /** How their tables are laid, or null when they do not use that tool. */
    laid: LaidSent | null;
    constraints: Array<{ kind: string; guests: string[] }>;
    /** Guests coming who know nobody at their table. */
    alone: string[];
    /** How the seating stands, in words' worth of facts: guests as codes. */
    plan: SeatingFacts;
    /** Agreed costs and payments, in the couple's own currency. Suppliers as codes (S2). */
    money: {
      budget: number | null;
      committed: number;
      paid: number;
      /** Agreed but not yet paid: committed less paid. */
      stillToPay: number;
      left: number | null;
      /** What the Bar estimates the drinks will cost, or null. */
      drinksEstimate: number | null;
      toPay: Array<{ supplier: string; what: string; amount: number; due: string | null }>;
      /** Who is paid, by code and trade ("florist"), so she can show a supplier's card. Never a number or an address. */
      suppliers: Array<{ code: string; trade: string | null }>;
    };
    /** Their tasks before the day: open ones by when, and how many are done. */
    checklist: {
      overdue: Array<Task & { due: string }>;
      comingUp: Array<Task & { due: string }>;
      later: Array<Task & { due: string }>;
      undated: Task[];
      done: number;
    };
    /** The day itself, in order: when, what, where, and who is on each job then. */
    day: Array<{ time: string; what: string; where: string; jobs: Array<{ code: string; job: string; who: string[]; links?: string }> }>;
    /** Group photos in order, who is coming in each, and whether a helper has ticked it taken. */
    photos: Array<{ photo: string; who: string[]; done: boolean }>;
    /** The crew who could bring or do something, as codes: the choices when asked who should. */
    helpers: string[];
    /** Boxes for the day: where each is needed and who brings it, as codes; empty `bringers` means nobody yet. */
    boxes: Array<{ number: number; name: string; where: string | null; bringers: string[]; /** What is packed in it, by name, so "where are the place cards?" can be found. */ items: string[] }>;
    /** Who walks at the ceremony, in order: the group, when they set off and the music. No individual names; the card names them on the device. */
    ceremony: Array<{ group: string; cue: string; song: string | null }>;
    /** Their website: its design, its sections and their words, and the day as guests see it. Never a link, an address or who to ask. */
    site: SiteSent;
    /** Our style: which of the kit's colours, lettering and layout they have. */
    style: StyleSent;
    todo: Array<{ severity: string; message: string }>;
    /** What Charis can offer to do right now. Counts only, no names. */
    actions: Array<{ id: ActionId; does: string }>;
    /** What the couple asked her to remember, people as codes. */
    notes: string[];
  };
  /** Code to real name. Stays in the browser. */
  names: Record<string, string>;
  /** Code to guest or helper id, so Charis can say who she means. Stays in the browser. */
  ids: Record<string, string>;
  /** Finds people in what is typed, to swap for codes. Stays in the browser. */
  people: Matcher;
}

/** A task's words, who is doing it (people and teams as codes) and what it is linked to. */
type Task = {
  task: string;
  who: string[];
  links?: string;
};

/** `taken` is the group photos ticked off on a helper's link, which live with the link and not in the wedding. */
export function assistantContext(doc: Knotwork, raw: unknown, today: string = todayIso(), time: string = clock(), taken: ReadonlySet<string> = new Set()): AssistantContext {
  const guests = Object.values(readGuests(doc));
  const seating = readSeating(doc);
  const crew = readCrew(doc);
  const places = dayPlaces(doc);

  const names: Record<string, string> = {};
  const codeOf = new Map<string, string>();
  const named: Named[] = [];
  guests.forEach((guest, i) => {
    const code = `G${i + 1}`;
    codeOf.set(guest.id, code);
    names[code] = guestName(guest);
    named.push({ code, full: guestName(guest), first: guest.firstName, last: guest.lastName, knownAs: guest.knownAs });
  });
  // A crew member who is also a guest already has a guest code.
  const personCode = new Map(crew.people.filter((p) => p.guestId && codeOf.has(p.guestId)).map((p) => [p.id, codeOf.get(p.guestId!)!]));
  crew.people
    .filter((person) => !person.guestId || !codeOf.has(person.guestId))
    .forEach((person, i) => {
      const code = `P${i + 1}`;
      codeOf.set(person.id, code);
      personCode.set(person.id, code);
      names[code] = person.name;
      const [first, ...rest] = person.name.trim().split(/\s+/);
      named.push({ code, full: person.name, first, last: rest.join(" ") });
    });
  // The couple: their guest code when the guest list has them once, else a code of their own.
  const partners = coupleGuests(doc);
  const couple = doc.event.partners.filter((name) => name.trim()).map((name, i) => {
    const guest = partners[i];
    if (guest) return codeOf.get(guest.id)!;
    const code = `C${i + 1}`;
    names[code] = name;
    const [first, ...rest] = name.trim().split(/\s+/);
    named.push({ code, full: name, first, last: rest.join(" ") });
    return code;
  });

  const accounts = money(crew);
  // Suppliers are businesses, but a business can be named for a person: a code each, like everyone else.
  // By the whole name only: "Okafor Flowers" alone, not "flowers" in every question.
  // Every team, paid or not: a florist with no price agreed still has a number to show.
  const supplierCode = new Map(crew.teams.map((team, i) => [team.id, `S${i + 1}`]));
  for (const team of crew.teams) {
    const code = supplierCode.get(team.id)!;
    names[code] = team.name;
    named.push({ code, full: team.name });
  }

  const people = matcher(named);
  const clean = (text: string) => redact(text, people);
  const tableLabel = (id: string | null) => (id && seating.tables[id] ? clean(seating.tables[id].label) : null);
  const groupName = (id: string | null) => (id && seating.groups[id] ? clean(seating.groups[id].name) : null);
  const coming = guests.filter(isComing);
  const evening = eveningOnly(doc);
  const dietary: Record<string, number> = {};
  const dietaryYes: Record<string, number> = {};
  for (const guest of coming) for (const key of dietaryNeeds(guest)) dietary[key] = (dietary[key] ?? 0) + 1;
  for (const guest of coming) if (guest.rsvpStatus === "confirmed") for (const key of dietaryNeeds(guest)) dietaryYes[key] = (dietaryYes[key] ?? 0) + 1;
  const tasks = checklist(crew, today);
  // A job given to a supplier or a team names it too, so it never reads as nobody's.
  const who = (job: Job) => [...job.personIds.map((pid) => personCode.get(pid) ?? "unknown"), ...(job.teamId && supplierCode.has(job.teamId) ? [supplierCode.get(job.teamId)!] : [])];
  // A photo's typed name only: one made up from its people can carry a name typed only there.
  const noShots = hiddenToolIds(doc).has("group-shots");
  const typed = new Map(readShots(doc).sections.flatMap((section) => section.shots.map((shot) => [shot.id, shot.label || "unnamed"])));
  // Labels only: the detail beside one can be a phone number.
  const linked = (job: Job) => {
    const said = viewLinks(doc, job.links).flatMap((view) => {
      if (!view.found || (view.ref.kind === "shot" && noShots)) return [];
      const label = view.ref.kind === "shot" ? typed.get(view.ref.ref)! : view.found.label;
      return [`${SLOT_LABELS[view.slot].toLowerCase()} ${clean(withoutContacts(label))}`];
    });
    return said.length ? { links: said.join("; ") } : {};
  };
  const task = (job: Job): Task => ({ task: clean(job.label), who: who(job), ...linked(job) });
  const dated = (list: typeof tasks.overdue) => list.slice(0, LISTED).map((job) => ({ ...task(job), due: job.dueOn }));
  // Jobs on the day, numbered so she can point at one.
  const jobCode = new Map(crew.jobs.filter((job) => job.blockId !== null).map((job, i) => [job.id, `J${i + 1}`]));
  const cast = readCast(doc);
  const photos = (noShots ? [] : readShots(doc).sections).flatMap((section) =>
    section.shots.map((shot) => {
      const group = resolveMembers(shot, readGuests(doc), seating, cast.roles, cast.customRoles, doc.event);
      return {
        // Only what was typed as the photo's name: one made up from its people can carry a name typed only there.
        photo: shot.label ? clean(withoutContacts(shot.label)) : "unnamed",
        // Guests only, as codes. A name typed into one photo is on no list to hide it by, so it is not sent.
        who: comingTo(group.people).flatMap((person) => (person.guestId ? (codeOf.get(person.guestId) ?? []) : [])),
        done: taken.has(shot.id),
      };
    }),
  );

  const { laid, ids: laidIds } = laidSent(doc, clean);

  return {
    names,
    ids: { ...Object.fromEntries([...codeOf, ...supplierCode, ...jobCode].map(([id, code]) => [code, id])), ...laidIds },
    people,
    wedding: {
      date: doc.event.date,
      daysUntil: doc.event.date ? daysUntil(doc.event.date, today) : null,
      venue: clean(doc.event.venueName),
      english: wordsOf(doc.event) === "us" ? "US" : "UK",
      couple,
      counts: {
        guests: guests.length,
        yes: guests.filter((guest) => guest.rsvpStatus === "confirmed").length,
        no: guests.length - coming.length,
        waiting: guests.filter((guest) => guest.rsvpStatus === "pending").length,
        eveningOnly: coming.filter((guest) => evening.has(guest.id)).length,
        seated: dining(doc).filter((guest) => guest.assignedTableId !== null).length,
        dietary,
        dietaryYes,
        // The couple's reply link: how many guests answered through it, and per part of the day who is coming.
        rsvp: {
          links: Object.keys(readRsvp(doc).links).length,
          answeredOnline: guests.filter((guest) => guest.rsvpAt).length,
          events: readEvents(doc).map((event) => ({
            name: clean(event.name),
            yes: guests.filter((guest) => guest.rsvpEvents?.[event.id] === "yes").length,
            no: guests.filter((guest) => guest.rsvpEvents?.[event.id] === "no").length,
          })),
        },
        tables: Object.keys(seating.tables).length,
        seats: Object.values(seating.tables).reduce((sum, table) => sum + table.capacity, 0),
      },
      guests: {
        columns: GUEST_COLUMNS,
        rows: guests.map((guest) => [
          codeOf.get(guest.id)!,
          guest.rsvpStatus,
          // The category only. What the guest actually wrote (`dietaryRaw`) can be medical.
          dietaryNeeds(guest).join(" + "),
          guest.side,
          tableLabel(guest.assignedTableId),
          groupName(guest.groupId),
          guest.plusOneOf ? (codeOf.get(guest.plusOneOf) ?? null) : null,
          guest.subgroupId && seating.subgroups[guest.subgroupId] ? clean(seating.subgroups[guest.subgroupId]!.name) : null,
          guest.familyId && seating.families[guest.familyId] ? clean(seating.families[guest.familyId]!.name) : null,
        ]),
      },
      tables: Object.values(seating.tables).map((table) => ({
        label: clean(table.label),
        capacity: table.capacity,
        seated: guests.filter((guest) => guest.assignedTableId === table.id).length,
        designation: table.designation,
      })),
      laid,
      constraints: seating.constraints.map((constraint) => ({
        kind: constraint.kind,
        guests: constraint.guestIds.map((id) => codeOf.get(id) ?? "unknown"),
        // No note: it is the couple's own words about two people, and can say why.
      })),
      alone: aloneAtTables(doc).map((guest) => codeOf.get(guest.id)!),
      plan: seatingFacts(doc, codeOf, clean),
      money: {
        budget: accounts.budget,
        committed: accounts.committed,
        paid: accounts.paid,
        stillToPay: accounts.committed - accounts.paid,
        left: accounts.left,
        drinksEstimate: drinksEstimate(doc),
        toPay: accounts.toPay
          .slice(0, LISTED)
          .map((payment) => ({ supplier: supplierCode.get(payment.teamId)!, what: payment.kind, amount: payment.amount, due: payment.dueOn || null })),
        suppliers: crew.teams.map((team) => ({ code: supplierCode.get(team.id)!, trade: team.tag === null ? null : clean(team.tag) })),
      },
      checklist: {
        overdue: dated(tasks.overdue),
        comingUp: dated(tasks.comingUp),
        later: dated(tasks.later),
        undated: tasks.undated.slice(0, LISTED).map(task),
        done: tasks.done.length,
      },
      day: [...places]
        .sort(([, a], [, b]) => a.startMin - b.startMin)
        .map(([id, place]) => ({
          time: `${hhmm(place.startMin)}–${hhmm(place.endMin)}`,
          what: clean(place.label),
          where: clean(place.location),
          jobs: crew.jobs
            .filter((job) => job.blockId === id)
            .map((job) => ({ code: jobCode.get(job.id)!, job: clean(job.label), who: who(job), ...linked(job) })),
        })),
      photos,
      helpers: [...personCode.values()],
      boxes: readBoxes(doc).boxes.map((box) => ({
        number: box.number,
        name: clean(box.name),
        where: box.blockId ? clean(places.get(box.blockId)?.location ?? "") || null : null,
        bringers: box.personIds.map((pid) => personCode.get(pid) ?? "unknown"),
        items: box.items.map((item) => clean(item.label)),
      })),
      ceremony: (walkingOrder(doc)?.groups ?? []).map((group) => ({ group: clean(group.label), cue: clean(group.cue), song: group.song === null ? null : clean(group.song) })),
      site: siteSent(doc, clean),
      style: styleSent(doc),
      now: { date: today, time },
      todo: readiness(doc, raw, today).map((item) => ({ severity: item.severity, message: clean(item.message) })),
      actions: offers(doc),
      notes: readNotes(doc).map((note) => clean(note.text)),
    },
  };
}

/**
 * The people finder with the codes an answer was asked with. A guest added or
 * removed since renumbers `assistantContext`, so labels in an old answer are
 * matched with the turn's own codes, and each guest still here by their id.
 */
export function peopleAsAsked(doc: Knotwork, names: Record<string, string>, ids: Record<string, string>): Matcher {
  const guests = readGuests(doc);
  return matcher(
    Object.entries(names).map(([code, full]): Named => {
      if (code.startsWith("S")) return { code, full };
      const guest = guests[ids[code] ?? ""];
      if (guest) return { code, full, first: guest.firstName, last: guest.lastName, knownAs: guest.knownAs };
      const [first, ...rest] = full.trim().split(/\s+/);
      return { code, full, first, last: rest.join(" ") };
    }),
  );
}

export const GUEST_COLUMNS = ["code", "rsvp", "dietary", "side", "table", "group", "plusOneOf", "subgroup", "family"] as const;

/** How many of a list are sent: enough to plan with, not the whole history. */
const LISTED = 15;

/** The time on this device, as 14:05. */
function clock(): string {
  const now = new Date();
  return hhmm(now.getHours() * 60 + now.getMinutes());
}

/**
 * Codes in the model's answer swapped back for names, for the person reading it.
 *
 * `streaming`: a code at the very end may be half-arrived ("G1" of "G12"), so it
 * is left until the next word shows where it ends.
 */
export function reveal(text: string, names: Record<string, string>, streaming = false): string {
  const code = streaming ? /\b[GPCS]\d+\b(?=\D)/g : /\b[GPCS]\d+\b/g;
  return text.replace(code, (found) => names[found] || found);
}

