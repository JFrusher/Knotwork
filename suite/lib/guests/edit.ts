import { applyPatch } from "@/apps/seating/store/patch";
import { addConstraint, assignGuest, ruleFor, removeGuests, unassignGuest, updateGuest, actionCreators } from "@/apps/seating/store/actions";
import { emptyPlan, SEATING_KEYS } from "@/apps/seating/store/plan";
import type { Action, Constraint, Family, Guest, Plan, Subgroup } from "@/apps/seating/store/types";
import { normaliseDietary } from "@/lib/model/dietary";
import type { RsvpStatus, Side } from "@/lib/model/types";
import { sitsIn, type PlaceKind } from "./places";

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
  | { firstName: string; lastName: string; email: string }
  | { rsvpStatus: RsvpStatus }
  | { side: Side }
  /** What the stationery calls them; empty for whatever the design's format makes of their name. */
  | { knownAs: string }
  /** In the guest's own words; the requirement is read from them, as Seating does. */
  | { dietaryRaw: string }
  | { addTag: string }
  | { removeTag: string }
  | { gift: string }
  | { thankedOn: string };

function patchFor(change: GuestChange, guest: Raw): Raw {
  if ("dietaryRaw" in change) return { dietaryRaw: change.dietaryRaw, dietary: normaliseDietary(change.dietaryRaw) };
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
      return guest ? updateGuest(id, patchFor(change, guest as unknown as Raw) as Partial<Guest>)(plan) : null;
    }),
  );
}

/** A late addition typed in by hand: on the list, in the group, subgroup or family `placeId` if one is given, and at `tableId` likewise, unless they are not coming. */
export function addOneGuest(slices: GuestSlices, who: Partial<Guest>, tableId: string | null, placeId = ""): GuestSlices {
  let next = run(slices, [actionCreators.addGuest(who)]);
  const id = Object.keys(next.guests).find((key) => !(key in slices.guests));
  if (!id) throw new Error("The guest was not added.");
  if (placeId) next = placeGuests(next, [id], placeId);
  return tableId === null || who.rsvpStatus === "declined" ? next : seatGuests(next, [id], tableId);
}

const heldIn = (slices: GuestSlices, key: "groups" | "subgroups" | "families") => (slices.seating[key] ?? {}) as Raw;

/**
 * Put them in a group, subgroup or family, or with "" take them out of all
 * three. A guest is in one place: joining a family takes on the group it sits
 * in, and joining a group leaves their family. Out of a group is out of the
 * family in it, for them alone; a plus-one's place is their own.
 */
export function placeGuests(slices: GuestSlices, ids: readonly string[], placeId: string): GuestSlices {
  const { addToGroup, addToSubgroup, addToFamily, removeFromFamily, removeFromGroup } = actionCreators;
  if (placeId === "") return run(slices, ids.map((id): Action => (plan) => (plan.guests[id]?.groupId ? removeFromGroup(id) : removeFromFamily(id))(plan)));
  const join = placeId in heldIn(slices, "families") ? addToFamily : placeId in heldIn(slices, "subgroups") ? addToSubgroup : placeId in heldIn(slices, "groups") ? addToGroup : null;
  if (!join) throw new Error("That group or family is gone.");
  return run(slices, ids.map((id) => join(placeId, id)));
}

/** A group, subgroup or family to make. `inside` is the id of what it sits in: a group for a subgroup; a group, a subgroup or "" for a family. */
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
        : createFamily({ name: called, ...(inside in heldIn(slices, "subgroups") ? { parentSubgroupId: inside } : { parentGroupId: inside || null }) });
  const key = kind === "group" ? "groups" : kind === "subgroup" ? "subgroups" : "families";
  const next = run(slices, [make]);
  const id = Object.keys(heldIn(next, key)).find((made) => !(made in heldIn(slices, key)));
  if (!id) throw new Error("The group it goes in is gone.");
  return { slices: next, id };
}

const KEYS = { group: "groups", subgroup: "subgroups", family: "families" } as const;

function kindOf(slices: GuestSlices, id: string): PlaceKind {
  const kind = (["family", "subgroup", "group"] as const).find((k) => id in heldIn(slices, KEYS[k]));
  if (!kind) throw new Error("That group or family is gone.");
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

const familiesIn = (slices: GuestSlices, holds: (family: Family) => boolean) => (Object.values(heldIn(slices, "families")) as Family[]).filter(holds).map((family) => family.id);

/**
 * Move a whole family or subgroup, with everyone in it: a family into a group or
 * subgroup, or with "" out on its own; a subgroup into another group. The place
 * is re-hung first, and then each member joins it afresh, which is what brings
 * their group and subgroup along.
 */
export function movePlace(stored: GuestSlices, id: string, inside: string): GuestSlices {
  const slices = settled(stored, id);
  const kind = kindOf(slices, id);
  if (inside === "" ? kind !== "family" : !sitsIn(kind, kindOf(slices, inside))) throw new Error(`A ${kind} cannot go there.`);
  const { addToFamily, addToSubgroup } = actionCreators;
  const members = membersOf(slices, kind, id);
  const hang = (label: string, payload: (plan: Plan) => Partial<Pick<Plan, "families" | "subgroups">>): Action => (plan) => ({ type: "MOVE_PLACE", label, payload: payload(plan) });

  if (kind === "family") {
    const subgroup = heldIn(slices, "subgroups")[inside] as Subgroup | undefined;
    const parents = { parentGroupId: subgroup ? subgroup.parentGroupId : inside || null, parentSubgroupId: subgroup ? inside : null };
    return run(slices, [hang("Move family", (plan) => ({ families: { [id]: { ...plan.families[id]!, ...parents } } })), ...members.map((guestId) => addToFamily(id, guestId))]);
  }
  const own = familiesIn(slices, (family) => family.parentSubgroupId === id);
  return run(slices, [
    hang("Move subgroup", (plan) => ({
      subgroups: { [id]: { ...plan.subgroups[id]!, parentGroupId: inside } },
      families: Object.fromEntries(own.map((familyId) => [familyId, { ...plan.families[familyId]!, parentGroupId: inside }])),
    })),
    ...members.map((guestId): Action => (plan) => {
      const familyId = plan.guests[guestId]!.familyId;
      return (familyId && own.includes(familyId) ? addToFamily(familyId, guestId) : addToSubgroup(id, guestId))(plan);
    }),
  ]);
}

/** Give a place its name, its colour and what it sits in, all at once. */
export function editPlace(slices: GuestSlices, id: string, { name, colour, inside }: { name: string; colour: string; inside: string }): GuestSlices {
  const called = name.trim();
  if (!called) throw new Error("Give it a name.");
  const kind = kindOf(slices, id);
  const a = actionCreators;
  const [rename, recolour] = kind === "group" ? [a.renameGroup, a.recolourGroup] : kind === "subgroup" ? [a.renameSubgroup, a.recolourSubgroup] : [a.renameFamily, a.recolourFamily];
  const next = run(slices, [rename(id, called), ...(colour ? [recolour(id, colour)] : [])]);
  const { parentGroupId, parentSubgroupId } = heldIn(next, KEYS[kind])[id] as Partial<Family>;
  return kind === "group" || inside === (parentSubgroupId || parentGroupId || "") ? next : movePlace(next, id, inside);
}

/**
 * Take a place away and leave everyone in it on the list. The families in it
 * are kept, a step further out: a family is who shares an invitation and a
 * reply link, and undoing a group is no reason to undo those.
 */
export function removePlace(stored: GuestSlices, id: string): GuestSlices {
  const slices = settled(stored, id);
  const kind = kindOf(slices, id);
  if (kind === "family") return run(slices, [actionCreators.dissolveFamily(id)]);
  const { subgroups, groups } = { subgroups: heldIn(slices, "subgroups") as Record<string, Subgroup>, groups: heldIn(slices, "groups") };
  const outer = kind === "subgroup" ? (subgroups[id]!.parentGroupId ?? "") : "";
  const held = familiesIn(slices, (f) => f.parentSubgroupId === id || f.parentGroupId === id || (f.parentSubgroupId !== null && subgroups[f.parentSubgroupId ?? ""]?.parentGroupId === id));
  const kept = held.reduce((so, familyId) => movePlace(so, familyId, outer in groups ? outer : ""), slices);
  return run(kept, [kind === "group" ? actionCreators.dissolveGroup(id) : actionCreators.dissolveSubgroup(id)]);
}

/** Put everyone and everything in one place into another of its kind, and take the emptied one away. */
export function joinPlaces(stored: GuestSlices, from: string, into: string): GuestSlices {
  const slices = settled(stored, from);
  const kind = kindOf(slices, from);
  if (from === into || kind !== kindOf(slices, into)) throw new Error("Only two of a kind can be joined.");
  if (kind === "group") return run(slices, [actionCreators.mergeGroups(from, into)]);
  const moved = familiesIn(slices, (f) => kind === "subgroup" && f.parentSubgroupId === from).reduce((so, familyId) => movePlace(so, familyId, into), slices);
  return removePlace(placeGuests(moved, membersOf(moved, kind, from), into), from);
}

/** Seat them at a table, or with `null` take them off whichever they are at. */
export function seatGuests(slices: GuestSlices, ids: readonly string[], tableId: string | null): GuestSlices {
  return run(
    slices,
    ids.map((id) => (tableId === null ? unassignGuest(id) : assignGuest(id, tableId))),
  );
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
