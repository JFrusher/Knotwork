import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";
import { newGuest } from "@/lib/model/factories";
import { dietaryText, normaliseDietary } from "@/lib/model/dietary";
import { sideLabel } from "@/lib/model/partners";
import { changeGuests, dropGuests, makePlace, placeGuests, seatByTableName, type GuestSlices } from "@/lib/guests/edit";
import type { PlaceKind } from "@/lib/guests/places";
import { householdId } from "@/lib/guests/households";
import { coerceGuests } from "@/lib/model/slices";
import type { CsvTable } from "./csv";

/**
 * Turning an uploaded guest list into guests.
 *
 * The mapping is guessed, never enforced: a column the guesser misses is still
 * bindable by hand, and a list with none of these headers still imports — as
 * names and nothing else. Refusing an unfamiliar export would send the user
 * back to a spreadsheet, which is the thing this replaces.
 *
 * Patterns are Stationery's `guessMapping` and Seating's `csvParser` merged, since
 * between them they already covered the exports these lists arrive as.
 *
 * The one importer. Seating had a second, with different rules — it replaced
 * the list on request, matched by email, and stored diets as keys where this
 * one stored the file's words — and a guest list imported one way looked
 * different to the tools than one imported the other. This keeps the better
 * rule from each, and nothing it produces is written until the couple has seen
 * the preview.
 */

export interface FieldMapping {
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  email: string | null;
  address: string | null;
  rsvp: string | null;
  dietary: string | null;
  entree: string | null;
  side: string | null;
  notes: string | null;
  knownAs: string | null;
  tags: string | null;
  /** The household. Theirs to make when nobody is in it yet. */
  family: string | null;
  /** "Uni friends", or "Uni friends · Flatmates" with a subgroup, as the guest list downloads it. */
  group: string | null;
  table: string | null;
  child: string | null;
}

export const MAPPABLE_FIELDS: Array<{ key: keyof FieldMapping; label: string }> = [
  { key: "firstName", label: "First name" },
  { key: "lastName", label: "Last name" },
  { key: "fullName", label: "Full name" },
  { key: "email", label: "Email" },
  { key: "address", label: "Postal address" },
  { key: "rsvp", label: "RSVP" },
  { key: "dietary", label: "Dietary" },
  { key: "entree", label: "Main course" },
  { key: "side", label: "Side" },
  { key: "notes", label: "Notes" },
  { key: "knownAs", label: "Known as" },
  { key: "family", label: "Household" },
  { key: "group", label: "Group" },
  { key: "table", label: "Table" },
  { key: "child", label: "Child" },
  { key: "tags", label: "Tags" },
];

/** Checked in order; the first header matching a pattern wins that field. */
const PATTERNS: Array<[keyof FieldMapping, RegExp]> = [
  // The optional "guest" prefix covers RSVP exports that label every column
  // with whose it is: "Guest First", "Guest Surname".
  ["firstName", /^(guest)?(first|firstname|forename|givenname|given|fname)$/],
  ["lastName", /^(guest)?(last|lastname|surname|familyname|lname)$/],
  ["fullName", /^(name|fullname|guest|guestname|displayname)$/],
  ["email", /^(email|e-?mail|mail|emailaddress(es)?)$/],
  ["address", /^(address|postaladdress(es)?|mailingaddress|homeaddress)$/],
  ["rsvp", /^(rsvp|reply|replied|attending|attend|coming|response|status|rsvpstatus)$/],
  [
    "dietary",
    /^(dietary|diet|dietaryneeds|dietaryrequirements?|dietaryrestrictions?|requirements|allergies|allergy|allergens|restrictions)$/,
  ],
  ["entree", /^(entree|entrée|main|maincourse|meal|mealchoice|course)$/],
  ["side", /^(side|guestof|relation)$/],
  ["notes", /^(notes?|comment|comments|remark|remarks)$/],
  ["knownAs", /^(knownas|nickname)$/],
  // "Party" is the household invited together (Joy, The Knot), never a side.
  ["family", /^(family|household|party|partyname|partyhousehold)$/],
  // "Guest Group" is Bridebook's.
  ["group", /^(guest)?groups?$/],
  ["table", /^(table|tablename|tablenumber|tableno)$/],
  ["child", /^(child|ischild|agegroup|agegroupchild)$/],
  ["tags", /^tags?$/],
];

const normalise = (header: string): string => header.toLowerCase().replace(/[^a-z0-9é]/g, "");

export function guessMapping(headers: string[]): FieldMapping {
  const guesses: FieldMapping = {
    firstName: null,
    lastName: null,
    fullName: null,
    email: null,
    address: null,
    rsvp: null,
    dietary: null,
    entree: null,
    side: null,
    notes: null,
    knownAs: null,
    tags: null,
    family: null,
    group: null,
    table: null,
    child: null,
  };

  for (const header of headers) {
    const key = normalise(header);
    for (const [field, pattern] of PATTERNS) {
      if (guesses[field] === null && pattern.test(key)) {
        guesses[field] = header;
        break;
      }
    }
  }

  // "First, Family" is a name in two halves. Beside a last name or a whole name, Family is the household.
  if (guesses.firstName && !guesses.lastName && !guesses.fullName && normalise(guesses.family ?? "") === "family") {
    guesses.lastName = guesses.family;
    guesses.family = null;
  }
  // "Food" is what they can eat, as on the Guests page, unless another column says that.
  const food = headers.find((header) => normalise(header) === "food") ?? null;
  if (guesses.dietary === null) guesses.dietary = food;
  else guesses.entree ??= food;

  return guesses;
}

/** A list this long is a mistake, not a wedding. */
export const MAX_ROWS = 5000;

const COMING = new Set([
  "yes", "y", "confirmed", "confirm", "true", "1", "attending", "coming", "accepted", "going",
]);
const NOT_COMING = new Set([
  "no", "n", "declined", "decline", "false", "0", "regrets", "regret", "not attending", "not coming",
  "cannot", "can't",
]);

/** Every distinct answer in the RSVP column, for the couple to say what each means. */
export function rsvpAnswers(table: CsvTable, mapping: FieldMapping): string[] {
  if (!mapping.rsvp) return [];
  const answers = new Set<string>();
  for (const row of table.rows) {
    const value = (row[mapping.rsvp] ?? "").trim();
    if (value) answers.add(value);
  }
  return [...answers].sort((a, b) => a.localeCompare(b));
}

/**
 * A first guess at what each answer means. Only a guess: exports word this
 * every way there is, and the preview lets the couple correct any of it.
 */
export function guessRsvpMeaning(answers: string[]): Record<string, RsvpStatus> {
  const meaning: Record<string, RsvpStatus> = {};
  for (const answer of answers) {
    const key = answer.trim().toLowerCase();
    meaning[answer] = COMING.has(key) ? "confirmed" : NOT_COMING.has(key) ? "declined" : "pending";
  }
  return meaning;
}

/** Every distinct answer in the Side column, for the couple to say whose each is. */
export function sideAnswers(table: CsvTable, mapping: FieldMapping): string[] {
  if (!mapping.side) return [];
  const answers = new Set<string>();
  for (const row of table.rows) {
    const value = (row[mapping.side] ?? "").trim();
    if (value) answers.add(value);
  }
  return [...answers].sort((a, b) => a.localeCompare(b));
}

/**
 * A first guess at whose side each answer means: a partner's name, or "both".
 * "Bride" and "Groom" are left for the couple — the words do not say which of
 * the two of them they are, and guessing would put a family on the wrong side.
 */
export function guessSideMeaning(
  answers: string[],
  event: Pick<WeddingEvent, "partners">,
): Record<string, Side> {
  // The words the guest list is downloaded with come first: they are exact. It may have been before the partners were named.
  const unnamed = { partners: ["", ""] as [string, string] };
  const ours = (["a", "b", "both"] as const).flatMap((side) => [event, unnamed].map((of) => [sideLabel(side, of).toLowerCase(), side] as const));
  const [a, b] = (event.partners ?? ["", ""]).map((name) => name.trim().toLowerCase());
  const meaning: Record<string, Side> = {};
  for (const answer of answers) {
    const key = answer.trim().toLowerCase();
    meaning[answer] =
      ours.find(([label]) => label === key)?.[1] ??
      (a && key.startsWith(a) ? "a" : b && key.startsWith(b) ? "b" : /^(both|shared)/.test(key) ? "both" : "");
  }
  return meaning;
}

/** What the couple has said the file's answers mean. */
interface Meanings {
  rsvp: Record<string, RsvpStatus>;
  side: Record<string, Side>;
}

/** A whole name in one column: everything before the last space is the first name. */
function splitFullName(full: string): { firstName: string; lastName: string } {
  // "Ann Lee +1" is Ann and somebody: the +1 is no part of her name.
  full = full.replace(/\s*(\+\s*1|\+ ?guest|and guest)\s*$/i, "");
  // The comma in "John Smith, Jr" is not the surname-first one.
  full = full.replace(/,(\s*(jr|sr|ii|iii|iv|phd|md|mbe|obe)\.?)$/i, "$1");
  // "Smith, John" is surname first.
  const [surname, first, ...more] = full.split(",").map((part) => part.trim());
  if (surname && first && more.length === 0) return { firstName: first, lastName: surname };
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return { firstName: full.trim(), lastName: "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1]! };
}

/** A row's name, from whichever of its columns are filled. A whole name fills in the halves that are missing, and never replaces one that is there. */
function nameIn(first: string, last: string, full: string): { firstName: string; lastName: string } {
  if (!full || (first && last)) return { firstName: first, lastName: last };
  const ends = (part: string) => full.toLowerCase().endsWith(` ${part.toLowerCase()}`);
  if (last) return { firstName: ends(last) ? full.slice(0, -last.length).trim() : full, lastName: last };
  if (first) return { firstName: first, lastName: full.toLowerCase().startsWith(`${first.toLowerCase()} `) ? full.slice(first.length).trim() : "" };
  return splitFullName(full);
}

interface ImportPlan {
  /** The whole guest list once imported — before anything in `missing` is removed. */
  guests: Record<string, Guest>;
  added: Guest[];
  updated: Guest[];
  unchanged: number;
  /** Already on the list, and not in this file. Kept unless the couple says otherwise. */
  missing: Guest[];
  /** Who "replace my list" removes: `missing`, less anyone who shares a name with a row nobody could place. */
  replaceable: Guest[];
  /**
   * Rows whose name is shared by more than one guest already on the list, with
   * no email to say which. Not in `guests`: guessing would edit the wrong Sarah
   * Smith, and adding them blindly would add every Sarah Smith again on every
   * re-import. The preview lists them for the couple to add by hand.
   */
  ambiguous: Guest[];
  /** Who the file puts in a family or group. Only guests who are in none: the couple's own sorting stands. */
  /** Guest id to the address a row gave them that they did not already have. */
  addresses: Map<string, string>;
  places: Array<{ guestId: string; family: string; group: string; table: string }>;
  /** Names that more than one new row carries: perhaps one person twice. */
  repeated: string[];
  /** Rows with no name at all. */
  skipped: number;
}

/** The fields an import may change on someone already on the list. */
const UPDATABLE = ["email", "postalAddress", "rsvpStatus", "dietary", "dietaryRaw", "entree", "notes", "side", "knownAs", "tags", "child"] as const;

/** Yes or no from a "Child" or "Age group" column; anything else says nothing. */
function childFrom(value: string): boolean | undefined {
  if (/^(y|yes|true|1|child|children|kid|infant|baby)$/i.test(value)) return true;
  return /^(n|no|false|0|adult)$/i.test(value) ? false : undefined;
}

/**
 * What importing this file would do, without doing it.
 *
 * Each row is a person. One already on the list is found by an email only they
 * have, then by a name no other guest shares — and never when both have an email and the
 * emails differ, because then they are two people. Found, they keep their name,
 * their seat, their groups and anything the file leaves blank; the file fills
 * in the rest. Nobody is removed here: the couple chooses from `missing` in the
 * preview. Someone the file says is not coming leaves their chair in
 * `applyImport`, as they would on the Guests page.
 */
export function planImport(
  table: CsvTable,
  mapping: FieldMapping,
  meanings: Meanings,
  existing: Record<string, Guest>,
): ImportPlan {
  const byEmail = new Map<string, Guest>();
  const knownTags = new Set<string>();
  const byName = new Map<string, Guest[]>();
  for (const guest of Object.values(existing)) {
    if (guest.email) byEmail.set(guest.email.trim().toLowerCase(), guest);
    for (const tag of guest.tags) knownTags.add(tag);
    const key = nameKey(guest.firstName, guest.lastName);
    byName.set(key, [...(byName.get(key) ?? []), guest]);
  }

  const guests: Record<string, Guest> = { ...existing };
  const used = new Set<string>();
  const addresses = new Map<string, string>();
  const added: Guest[] = [];
  const updated: Guest[] = [];
  const ambiguous: Guest[] = [];
  const places: ImportPlan["places"] = [];
  let unchanged = 0;
  let skipped = 0;

  const cell = (row: Record<string, string>, header: string | null): string =>
    // `toCsv` puts a quote before a cell a spreadsheet could run as a formula.
    header === null ? "" : (row[header] ?? "").trim().replace(/^'(?=[=+\-@])/, "").replace(/\r\n?/g, "\n");

  // An address a household shares does not say which of them a row is.
  const shared = new Set<string>();
  for (const emails of [Object.values(existing).map((guest) => guest.email), table.rows.map((row) => cell(row, mapping.email))]) {
    const seen = new Set<string>();
    for (const email of emails.map((e) => e.trim().toLowerCase())) (seen.has(email) ? shared : seen).add(email);
  }
  // Ours are joined with "; ", and one of our own can hold a comma: "RSVP: new, check".
  const tagsIn = (text: string) =>
    text.split(/;|^RSVP: /.test(text) || knownTags.has(text) ? ";" : ",").map((tag) => tag.trim()).filter(Boolean);

  for (const row of table.rows) {
    const { firstName, lastName } = nameIn(cell(row, mapping.firstName), cell(row, mapping.lastName), cell(row, mapping.fullName));
    if (!firstName && !lastName) {
      skipped++;
      continue;
    }

    const email = cell(row, mapping.email);
    const address = cell(row, mapping.address);
    const answer = cell(row, mapping.rsvp);
    const diet = cell(row, mapping.dietary);
    const side = cell(row, mapping.side);
    const tags = tagsIn(cell(row, mapping.tags));
    const family = cell(row, mapping.family);
    const group = cell(row, mapping.group);
    const named = cell(row, mapping.table);
    const table = /^(unassigned|tbc|tbd|none|n\/a|-)$/i.test(named) ? "" : named;
    const child = childFrom(cell(row, mapping.child));

    const byMail = email && !shared.has(email.toLowerCase()) ? byEmail.get(email.toLowerCase()) : undefined;
    const sameName = (byName.get(nameKey(firstName, lastName)) ?? []).filter(
      (guest) =>
        !used.has(guest.id) &&
        !(email && guest.email && guest.email.toLowerCase() !== email.toLowerCase()),
    );
    const match = byMail && !used.has(byMail.id) ? byMail : sameName.length === 1 ? sameName[0] : undefined;

    if (match) {
      used.add(match.id);
      if (address && address !== match.postalAddress) addresses.set(match.id, address);
      const newTags = tags.filter((tag) => !match.tags.includes(tag));
      // The label of a requirement with no words of its own is not new words.
      const newDiet = diet !== "" && diet !== dietaryText(match);
      const next: Guest = {
        ...match,
        email: email || match.email,
        ...(address ? { postalAddress: address } : {}),
        rsvpStatus: answer ? (meanings.rsvp[answer] ?? "pending") : match.rsvpStatus,
        dietary: newDiet ? normaliseDietary(diet) : match.dietary,
        dietaryRaw: newDiet ? diet : match.dietaryRaw,
        entree: cell(row, mapping.entree) || match.entree,
        notes: cell(row, mapping.notes) || match.notes,
        side: meanings.side[side] || match.side,
        knownAs: cell(row, mapping.knownAs) || match.knownAs,
        tags: newTags.length ? [...match.tags, ...newTags] : match.tags,
        ...(child === undefined || child === (match.child ?? false) ? {} : { child }),
      };
      guests[match.id] = next;
      // The couple's own sorting and seating stand: a file only fills what is empty.
      const unsorted = !match.familyId && !match.groupId;
      const place = {
        guestId: match.id,
        family: unsorted ? family : "",
        group: unsorted ? group : "",
        table: match.assignedTableId || next.rsvpStatus === "declined" ? "" : table,
      };
      const placed = (place.family || place.group || place.table) !== "";
      if (placed) places.push(place);
      if (placed || UPDATABLE.some((field) => next[field] !== match[field])) updated.push(next);
      else unchanged++;
      continue;
    }

    const guest = newGuest({
      firstName,
      lastName,
      email,
      ...(address ? { postalAddress: address } : {}),
      rsvpStatus: answer ? (meanings.rsvp[answer] ?? "pending") : "pending",
      dietary: normaliseDietary(diet),
      dietaryRaw: diet,
      entree: cell(row, mapping.entree),
      notes: cell(row, mapping.notes),
      side: side ? (meanings.side[side] ?? "") : "",
      knownAs: cell(row, mapping.knownAs),
      tags,
      ...(child ? { child } : {}),
    });
    const seat = guest.rsvpStatus === "declined" ? "" : table;
    if (family || group || seat) places.push({ guestId: guest.id, family, group, table: seat });
    if (address) addresses.set(guest.id, address);
    if (sameName.length > 1) {
      ambiguous.push(guest);
      continue;
    }
    guests[guest.id] = guest;
    added.push(guest);
  }

  const missing = Object.values(existing).filter((guest) => !used.has(guest.id));
  const unsure = new Set(ambiguous.map((guest) => nameKey(guest.firstName, guest.lastName)));
  const replaceable = missing.filter((guest) => !unsure.has(nameKey(guest.firstName, guest.lastName)));
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const guest of added) {
    const key = nameKey(guest.firstName, guest.lastName);
    if (seen.has(key)) repeated.add(`${guest.firstName} ${guest.lastName}`.trim());
    seen.add(key);
  }
  return { guests, added, updated, unchanged, missing, replaceable, ambiguous, places, addresses, skipped, repeated: [...repeated] };
}

function nameKey(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * The import as it is written: the planned list, plus whichever held-back rows
 * the couple chose to add, minus whoever they chose to remove — who also leave
 * every table, group, family and seating rule they were in. Whoever the file
 * says is not coming leaves their chair, and families, groups and tables it
 * names are joined, or made. `seating` is null when none of that touched the room, so
 * such an import writes the guest list and nothing else.
 */
export function applyImport(
  plan: ImportPlan,
  choices: { add: ReadonlySet<string>; remove: ReadonlySet<string> },
  seating: unknown,
): { guests: Record<string, unknown>; seating: Record<string, unknown> | null } {
  const guests: Record<string, unknown> = { ...plan.guests };
  for (const guest of plan.ambiguous) if (choices.add.has(guest.id)) guests[guest.id] = guest;
  const stored = typeof seating === "object" && seating !== null && !Array.isArray(seating) ? (seating as Record<string, unknown>) : {};
  let next: GuestSlices = { guests, seating: stored };
  if (choices.remove.size > 0) next = dropGuests(next, [...choices.remove]);
  const declined = plan.updated.filter((guest) => guest.rsvpStatus === "declined" && guest.assignedTableId).map((guest) => guest.id);
  if (declined.length > 0) next = changeGuests(next, declined, { rsvpStatus: "declined" });
  // Rows that name a group first, so a family's other rows find it there.
  for (const place of [...plan.places].sort((a, b) => Number(a.group === "") - Number(b.group === ""))) {
    if (place.guestId in next.guests) next = joinPlace(next, place);
  }
  const atTable = new Map<string, string[]>();
  for (const { guestId, table } of plan.places) {
    if (table && guestId in next.guests) atTable.set(table, [...(atTable.get(table) ?? []), guestId]);
  }
  next = seatByTableName(next, atTable);
  // A new address is the whole household's, except anyone the file gave their own.
  const people = coerceGuests(next.guests);
  for (const [guestId, postalAddress] of plan.addresses) {
    const guest = people[guestId];
    if (!guest) continue;
    const others = Object.values(people).filter((other) => !plan.addresses.has(other.id) && householdId(other, people) === householdId(guest, people));
    if (others.length > 0) next = changeGuests(next, others.map((other) => other.id), { postalAddress });
  }
  return { guests: next.guests, seating: next.seating === stored ? null : next.seating };
}

/** Into the family and group a row names, making whichever is not there yet. */
function joinPlace(slices: GuestSlices, { guestId, family, group }: { guestId: string; family: string; group: string }): GuestSlices {
  let next = slices;
  const PARTS = { group: ["groups", null], subgroup: ["subgroups", "parentGroupId"], family: ["families", null] } as const;
  const find = (kind: PlaceKind, name: string, inside: string): string => {
    const [key, parent] = PARTS[kind];
    const held = (next.seating[key] ?? {}) as Record<string, Record<string, unknown>>;
    const named = Object.entries(held).filter(([, it]) => String(it["name"] ?? "").trim().toLowerCase() === name.toLowerCase());
    // A household is the same one if someone in it is where this row is; one named by rows with no group joins the first.
    const members = (it: Record<string, unknown>) => ((it["memberIds"] ?? []) as string[]).map((id) => (next.guests[id] ?? {}) as Record<string, unknown>);
    const under = (it: Record<string, unknown>) => (parent ? String(it[parent] ?? "") : "");
    const same =
      kind === "family"
        ? (named.find(([, it]) => inside === "" || members(it).some((g) => (g["subgroupId"] || g["groupId"]) === inside)) ??
          named.find(([, it]) => members(it).every((g) => !g["groupId"])))
        : named.find(([, it]) => under(it) === inside);
    if (same) return same[0];
    const made = makePlace(next, { kind, name, inside: kind === "family" ? "" : inside });
    next = made.slices;
    return made.id;
  };
  const [groupName = "", subgroupName = ""] = group.split(" · ").map((name) => name.trim());
  let id = groupName ? find("group", groupName, "") : "";
  if (id && subgroupName) id = find("subgroup", subgroupName, id);
  // The group and the household are separate answers: the household is matched near the row's group, then joined on its own.
  const home = family ? find("family", family, id) : "";
  if (id) next = placeGuests(next, [guestId], id);
  return home ? placeGuests(next, [guestId], home) : next;
}
