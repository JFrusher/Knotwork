// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { applyPatch } from "@/apps/seating/store/patch";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { addConstraint, addTable, assignGuest, ruleFor, removeGuests, unassignGuest, updateGuest, actionCreators } from "@/apps/seating/store/actions";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { emptyPlan, SEATING_KEYS } from "@/apps/seating/store/plan";
import type { Action, Constraint, Guest, Plan } from "@/apps/seating/store/types";
import { normaliseDietary } from "@/lib/model/dietary";
import type { RsvpStatus, Side } from "@/lib/model/types";
import { sitsIn, type PlaceKind } from "./places";
import { invitedWith } from "@/lib/rsvp/dining";
import type { RsvpEvent } from "@/lib/rsvp/settings";

/**
 * Changes the Guests page makes, as Seating makes them.
 *
 * Seating already knows what moving somebody means — the guest's table and
 * the table's list change together, a seat-level table keeps its holes, the
 * occupant of a taken seat is moved off it — and saying it twice is how a
 * guest and a table come to disagree. So these run Seating's own commands,
 * over the slices as stored, and hand the slices back.
 *
 * As stored, not as Seating reads them: this page changes what it means to
 * and nothing else. A room Seating would tidy on its next edit is left as it
 * is, and a guest nobody touched is not rewritten.
 */

type Raw = Record<string, unknown>;

/** The two slices a guest lives in: the list, and the room they are seated in. */
export interface GuestSlices {
  guests: Raw;
  seating: Raw;
}

function run(slices: GuestSlices, actions: Action[]): GuestSlices {
  // Seating's plan is the room with the guests in it: whatever the room is
  // missing reads as empty, and nothing it has is rebuilt.
  const before: Plan = { ...emptyPlan(), ...(slices.seating as Partial<Plan>), guests: slices.guests as Record<string, Guest> };
  let plan = before;
  for (const action of actions) {
    const command = action(plan);
    if (command) plan = { ...plan, ...applyPatch(plan, command.payload) };
  }
  // Only the parts a command changed go back; every other one is as stored.
  const changed = SEATING_KEYS.filter((key) => plan[key] !== before[key]);
  if (changed.length === 0) return { guests: plan.guests, seating: slices.seating };
  return { guests: plan.guests, seating: { ...slices.seating, ...Object.fromEntries(changed.map((key) => [key, plan[key]])) } };
}

/** What can be set on many guests at once, and on one. */
export type GuestChange =
  | { firstName: string; lastName: string; email: string; child?: boolean }
  /** Given to everyone in the household, so one edit corrects it for all. */
  | { postalAddress: string }
  | { rsvpStatus: RsvpStatus }
  | { side: Side }
  /** What the stationery calls them; empty for whatever the design's format makes of their name. */
  | { knownAs: string }
  /** In the guest's own words; the requirement is read from them, as Seating does. */
  | { dietaryRaw: string }
  | { entree: string }
  | { addTag: string }
  | { removeTag: string }
  | { gift: string }
  | { thankedOn: string }
  /** The parts of the day they are invited to, ticked on them. */
  | { invitedTo: string[] }
  /** One more part, on top of what each is already invited to. */
  | { alsoInvite: string; events: RsvpEvent[] };

function patchFor(change: GuestChange, guest: Raw, guests: Record<string, Guest>): Raw {
  if ("dietaryRaw" in change) return { dietaryRaw: change.dietaryRaw, dietary: normaliseDietary(change.dietaryRaw) };
  if ("alsoInvite" in change) return { invitedTo: [...new Set([...invitedWith(guest as unknown as Guest, guests as never, change.events).map((e) => e.id), change.alsoInvite])] };
  if ("invitedTo" in change) return { invitedTo: change.invitedTo };
  const tags = Array.isArray(guest["tags"]) ? (guest["tags"] as string[]) : [];
  if ("addTag" in change) return { tags: tags.includes(change.addTag) ? tags : [...tags, change.addTag] };
  if ("removeTag" in change) return { tags: tags.filter((tag) => tag !== change.removeTag) };
  return change;
}

/** A reply of No also empties their chair, so `seating` can change too. */
export function changeGuests(slices: GuestSlices, ids: readonly string[], change: GuestChange): GuestSlices {
  return run(
    slices,
    ids.map((id): Action => (plan) => {
      const guest = plan.guests[id];
      return guest ? updateGuest(id, patchFor(change, guest as unknown as Raw, plan.guests) as Partial<Guest>)(plan) : null;
    }),
  );
}

/** A late addition typed in by hand: on the list, in each group or household named in `placeIds`, and at `tableId` likewise, unless they are not coming. */
export function addOneGuest(slices: GuestSlices, who: Partial<Guest>, tableId: string | null, placeIds: readonly string[] = []): GuestSlices {
  let next = run(slices, [actionCreators.addGuest(who)]);
  const id = Object.keys(next.guests).find((key) => !(key in slices.guests));
  if (!id) throw new Error("The guest was not added.");
  for (const placeId of placeIds) if (placeId) next = placeGuests(next, [id], placeId);
  return tableId === null || who.rsvpStatus === "declined" ? next : seatGuests(next, [id], tableId);
}

const heldIn = (slices: GuestSlices, key: "groups" | "subgroups" | "families") => (slices.seating[key] ?? {}) as Raw;

/** Where `placeGuests` puts someone to take them out of their group, or their household, and leave the other alone. */
export const NO_GROUP = "none:group";
export const NO_HOUSEHOLD = "none:household";

/**
 * Put them in a group, subgroup or household, or with "" take them out of all of
 * them. A group and a household are separate: joining one never changes the
 * other. A plus-one follows into a group or household, not out of one.
 */
export function placeGuests(slices: GuestSlices, ids: readonly string[], placeId: string): GuestSlices {
  const { addToGroup, addToSubgroup, addToFamily, removeFromFamily, removeFromGroup } = actionCreators;
  if (placeId === "" || placeId === NO_GROUP || placeId === NO_HOUSEHOLD) {
    const leaving = [...(placeId === NO_GROUP ? [] : [removeFromFamily]), ...(placeId === NO_HOUSEHOLD ? [] : [removeFromGroup])];
    return run(slices, ids.flatMap((id) => leaving.map((leave) => leave(id))));
  }
  const join = placeId in heldIn(slices, "families") ? addToFamily : placeId in heldIn(slices, "subgroups") ? addToSubgroup : placeId in heldIn(slices, "groups") ? addToGroup : null;
  if (!join) throw new Error("That group or household is gone.");
  return run(slices, ids.map((id) => join(placeId, id)));
}

/** A group, subgroup or household to make. `inside` is the group a subgroup sits in. */
export interface NewPlace {
  kind: PlaceKind;
  name: string;
  inside: string;
}

/** Makes it, empty, and says its id. */
export function makePlace(slices: GuestSlices, { kind, name, inside }: NewPlace): { slices: GuestSlices; id: string } {
  const called = name.trim();
  if (!called) throw new Error("Give it a name.");
  const { createEmptyGroup, createSubgroup, createFamily } = actionCreators;
  const make =
    kind === "group"
      ? createEmptyGroup({ name: called })
      : kind === "subgroup"
        ? createSubgroup(inside, { name: called })
        : createFamily({ name: called });
  const key = kind === "group" ? "groups" : kind === "subgroup" ? "subgroups" : "families";
  const next = run(slices, [make]);
  const id = Object.keys(heldIn(next, key)).find((made) => !(made in heldIn(slices, key)));
  if (!id) throw new Error("The group it goes in is gone.");
  return { slices: next, id };
}

const KEYS = { group: "groups", subgroup: "subgroups", family: "families" } as const;

function kindOf(slices: GuestSlices, id: string): PlaceKind {
  const kind = (["family", "subgroup", "group"] as const).find((k) => id in heldIn(slices, KEYS[k]));
  if (!kind) throw new Error("That group or household is gone.");
  return kind;
}

/** Who is in a place, by what the guests themselves say, as every list shows it: in the place's own order, then any it had missed. */
function membersOf(slices: GuestSlices, kind: PlaceKind, id: string): string[] {
  const listed = (heldIn(slices, KEYS[kind])[id] as { memberIds?: string[] }).memberIds ?? [];
  const saying = Object.keys(slices.guests).filter((guestId) => (slices.guests[guestId] as Raw)[`${kind}Id`] === id);
  return [...listed.filter((guestId) => saying.includes(guestId)), ...saying.filter((guestId) => !listed.includes(guestId))];
}

/** The place with its own list put right, so Seating's commands, which go by that list, act on the people the couple can see in it. */
function settled(slices: GuestSlices, id: string): GuestSlices {
  const kind = kindOf(slices, id);
  const key = KEYS[kind];
  const held = heldIn(slices, key);
  return { ...slices, seating: { ...slices.seating, [key]: { ...held, [id]: { ...(held[id] as Raw), memberIds: membersOf(slices, kind, id) } } } };
}

/**
 * Move a whole household or subgroup, with everyone in it: a household's people
 * into a group or subgroup, or with "" out of theirs; a subgroup into another
 * group. The household itself does not change.
 */
export function movePlace(stored: GuestSlices, id: string, inside: string): GuestSlices {
  const slices = settled(stored, id);
  const kind = kindOf(slices, id);
  if (inside === "" ? kind !== "family" : !sitsIn(kind, kindOf(slices, inside))) throw new Error("That cannot go there.");
  const members = membersOf(slices, kind, id);
  if (kind === "family") return placeGuests(slices, members, inside || NO_GROUP);
  const hang: Action = (plan) => ({ type: "MOVE_PLACE", label: "Move subgroup", payload: { subgroups: { [id]: { ...plan.subgroups[id]!, parentGroupId: inside } } } });
  return run(slices, [hang, ...members.map((guestId) => actionCreators.addToSubgroup(id, guestId))]);
}

/** Give a place its name and colour, and a subgroup its group, all at once. */
export function editPlace(slices: GuestSlices, id: string, { name, colour, inside }: { name: string; colour: string; inside: string }): GuestSlices {
  const called = name.trim();
  if (!called) throw new Error("Give it a name.");
  const kind = kindOf(slices, id);
  const a = actionCreators;
  const [rename, recolour] = kind === "group" ? [a.renameGroup, a.recolourGroup] : kind === "subgroup" ? [a.renameSubgroup, a.recolourSubgroup] : [a.renameFamily, a.recolourFamily];
  const next = run(slices, [rename(id, called), ...(colour ? [recolour(id, colour)] : [])]);
  const { parentGroupId } = heldIn(next, KEYS[kind])[id] as { parentGroupId?: string | null };
  return kind !== "subgroup" || inside === parentGroupId ? next : movePlace(next, id, inside);
}

/** Take a place away and leave everyone in it on the list. */
export function removePlace(stored: GuestSlices, id: string): GuestSlices {
  const slices = settled(stored, id);
  const { dissolveFamily, dissolveGroup, dissolveSubgroup } = actionCreators;
  const dissolve = { group: dissolveGroup, subgroup: dissolveSubgroup, family: dissolveFamily }[kindOf(slices, id)];
  return run(slices, [dissolve(id)]);
}

/** Put everyone and everything in one place into another of its kind, and take the emptied one away. */
export function joinPlaces(stored: GuestSlices, from: string, into: string): GuestSlices {
  const slices = settled(stored, from);
  const kind = kindOf(slices, from);
  if (from === into || kind !== kindOf(slices, into)) throw new Error("Only two of a kind can be joined.");
  if (kind === "group") return run(slices, [actionCreators.mergeGroups(from, into)]);
  return removePlace(placeGuests(slices, membersOf(slices, kind, from), into), from);
}

/** Seat them at a table, or with `null` take them off whichever they are at. */
export function seatGuests(slices: GuestSlices, ids: readonly string[], tableId: string | null): GuestSlices {
  return run(
    slices,
    ids.map((id) => (tableId === null ? unassignGuest(id) : assignGuest(id, tableId))),
  );
}

/** The table a file calls `name`: its label, or for "3" the label "Table 3". */
export function tableNamed(seating: Raw, name: string): string | null {
  const wanted = name.trim().toLowerCase();
  const tables = (seating["tables"] ?? {}) as Record<string, { label?: string }>;
  const found = Object.entries(tables).find(([, table]) => {
    const label = String(table.label ?? "").trim().toLowerCase();
    return label === wanted || label === `table ${wanted}`;
  });
  return found?.[0] ?? null;
}

/**
 * Seat people at the tables a file names. A room with no tables yet gets them made; a room already
 * laid out gets none, so nothing new lands on top of what is there. Nobody joins a full table.
 */
export function seatByTableName(slices: GuestSlices, byName: ReadonlyMap<string, readonly string[]>): GuestSlices {
  const empty = Object.keys((slices.seating["tables"] ?? {}) as Raw).length === 0;
  let next = slices;
  for (const [name, ids] of byName) {
    if (empty && !tableNamed(next.seating, name)) next = makeTable(next, name, ids.length);
    const tableId = tableNamed(next.seating, name);
    if (!tableId) continue;
    for (const id of ids) {
      const table = (next.seating["tables"] as Record<string, { capacity: number; seatMode?: string; assignedGuestIds?: Array<string | null> }>)[tableId]!;
      const seats = table.assignedGuestIds ?? [];
      if (seats.filter(Boolean).length >= table.capacity) break;
      // A table with numbered seats is given the first free one, or Seating would close the gaps up.
      const free = table.seatMode === "seat" ? Array.from({ length: table.capacity }, (_, i) => seats[i]).findIndex((seat) => !seat) : null;
      next = run(next, [assignGuest(id, tableId, free)]);
    }
  }
  return next;
}

/** A round table in setup's starting-room spacing, five to a row, called as the file calls it. */
function makeTable(slices: GuestSlices, name: string, people: number): GuestSlices {
  const at = Object.keys((slices.seating["tables"] ?? {}) as Raw).length;
  const y = 150 + Math.floor(at / 5) * 210;
  const label = /^\d+$/.test(name) ? `Table ${name}` : name;
  const made = run(slices, [addTable({ type: "round", x: 150 + (at % 5) * 200, y, label, capacity: Math.max(8, people) })]);
  const room = made.seating["room"] as { height?: number; spaces?: unknown } | undefined;
  // shortcut: a room Seating has saved keeps its size, so past twenty tables some sit below it until dragged.
  if (room?.spaces || y + 150 <= (room?.height ?? 900)) return made;
  return { ...made, seating: { ...made.seating, room: { width: 1200, ...room, height: y + 150 } } };
}

/** Off the list, and out of everything that points at them. */
export function dropGuests(slices: GuestSlices, ids: readonly string[]): GuestSlices {
  return run(slices, [removeGuests(ids)]);
}

/** A rule that two guests sit together, or are kept apart. One rule to a pair: a second is refused. */
export function pairGuests(slices: GuestSlices, kind: "together" | "apart", a: string, b: string): GuestSlices {
  if (!(a in slices.guests) || !(b in slices.guests)) throw new Error("Pick two guests from the list.");
  if (a === b) throw new Error("A rule needs two different guests.");
  const constraints = (slices.seating["constraints"] ?? []) as Constraint[];
  if (ruleFor(constraints, a, b)) throw new Error("There is already a rule about those two.");
  return run(slices, [addConstraint({ kind, guestIds: [a, b] })]);
}
