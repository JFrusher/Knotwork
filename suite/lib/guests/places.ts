/**
 * Where a guest belongs: a group or a subgroup of one (how the couple know
 * them), and a household (who shares their invitation; stored as a "family").
 * The two are separate. A household is shown inside a group only while all of
 * it is there. Everything offers and names them through here.
 */

import type { Knotwork } from "@jfrusher/knotwork";

export type PlaceKind = "group" | "subgroup" | "family";

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  /** The name, with who is in it when another place would read the same. */
  called: string;
  /** With what it sits in: "Uni friends › Flatmates". */
  path: string;
  /** What it sits in, when it does. */
  groupId?: string;
  subgroupId?: string;
  colour?: string;
}

interface Named {
  id: string;
  name: string;
  colour?: string;
  parentGroupId?: string | null;
  parentSubgroupId?: string | null;
}

/** The part of the room this reads: the suite's own reading of it, or Seating's. */
export interface Placed {
  groups: Record<string, Named>;
  subgroups: Record<string, Named>;
  families: Record<string, Named>;
}

export const PLACE_KINDS: Array<{ kind: PlaceKind; one: string; many: string }> = [
  { kind: "group", one: "group", many: "Groups" },
  { kind: "subgroup", one: "subgroup", many: "Subgroups" },
  { kind: "family", one: "household", many: "Households" },
];

/** A name two places share, told apart by who is in this one: "Smith (Ann, Bob)". */
export function tellApart(name: string, id: string, guests: Record<string, Belonging>): string {
  const inIt = Object.values(guests)
    .filter((g) => [g.familyId, g.subgroupId, g.groupId].includes(id))
    .map((g) => g.firstName || g.knownAs)
    .filter(Boolean);
  if (inIt.length === 0) return name;
  return `${name} (${inIt.slice(0, 2).join(", ")}${inIt.length > 2 ? ` +${inIt.length - 2}` : ""})`;
}

/** What `tellApart` reads of a guest. */
export interface Belonging {
  firstName: string;
  knownAs: string;
  groupId: string | null;
  subgroupId: string | null;
  familyId: string | null;
}

/** The group and subgroup every one of a household is in, if they all are. */
export function sharedPlace(familyId: string, guests: Record<string, Belonging>): { groupId: string | null; subgroupId: string | null } {
  const inIt = Object.values(guests).filter((g) => g.familyId === familyId);
  const shared = (key: "groupId" | "subgroupId") => (inIt[0] && inIt.every((g) => g[key] === inIt[0]![key]) ? inIt[0][key] : null);
  return { groupId: shared("groupId"), subgroupId: shared("subgroupId") };
}

/** Every place a guest can be put, by name. A subgroup whose group is gone is left out: Seating cannot put anyone in it. */
export function placesIn({ groups, subgroups, families }: Placed, guests: Record<string, Belonging>): Place[] {
  const place = (kind: PlaceKind, it: Named, group?: Named, subgroup?: Named): Place => ({
    id: it.id,
    kind,
    name: it.name,
    called: it.name,
    path: [group?.name, subgroup?.name, it.name].filter((name) => name !== undefined).join(" › "),
    ...(group ? { groupId: group.id } : {}),
    ...(subgroup ? { subgroupId: subgroup.id } : {}),
    ...(it.colour ? { colour: it.colour } : {}),
  });
  const all = [
    ...Object.values(groups).map((g) => place("group", g)),
    ...Object.values(subgroups)
      .filter((s) => s.parentGroupId && groups[s.parentGroupId])
      .map((s) => place("subgroup", s, groups[s.parentGroupId!])),
    ...Object.values(families).map((f) => {
      const { groupId, subgroupId } = sharedPlace(f.id, guests);
      return place("family", f, groups[groupId ?? ""], subgroups[subgroupId ?? ""]);
    }),
  ];
  // A household is often listed by name alone, so its name must differ from every other household's.
  const reads = (p: Place) => (p.kind === "family" ? p.name : p.path);
  return all
    .map((p) => {
      if (!all.some((other) => other.id !== p.id && other.kind === p.kind && reads(other) === reads(p))) return p;
      const called = tellApart(p.name, p.id, guests);
      return { ...p, called, path: p.path.slice(0, -p.name.length) + called };
    })
    .sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true, sensitivity: "base" }));
}

/** The closest place a guest is in: their family, else their subgroup, else their group, else "". */
export function placeOf(guest: { groupId: string | null; subgroupId: string | null; familyId: string | null }, places: readonly Place[]): string {
  return [guest.familyId, guest.subgroupId, guest.groupId].find((id) => id && places.some((p) => p.id === id)) ?? "";
}

/** A place with the places in it: a group's subgroups, then the households all there. */
export interface NestedPlace extends Place {
  within: NestedPlace[];
}

/** Every place under what it sits in, groups first. One whose holder is not itself a place stands under the next holder up, or on its own, so none goes unseen. */
export function nestPlaces(places: readonly Place[]): NestedPlace[] {
  const holderOf = (place: Place) => [place.subgroupId, place.groupId].find((id) => id && places.some((p) => p.id === id)) ?? "";
  const under = (holder: string): NestedPlace[] =>
    PLACE_KINDS.flatMap(({ kind }) => places.filter((place) => place.kind === kind && holderOf(place) === holder)).map((place) => ({ ...place, within: under(place.id) }));
  return under("");
}

/** Whether one place can sit in another: a family in a group or subgroup, a subgroup in a group. */
export const sitsIn = (kind: PlaceKind, holder: PlaceKind): boolean => (kind === "family" ? holder !== "family" : kind === "subgroup" && holder === "group");

/** The parts of the wedding, besides the room, that pick people by one of these places, as a couple would call them. */
export function namedBy(doc: Knotwork, going: readonly Pick<Place, "id">[]): string[] {
  // Looked for by id anywhere in the slice: links, events, questions and shots each keep it in a different spot.
  const naming = (slice: unknown) => going.some(({ id }) => (JSON.stringify(slice) ?? "").includes(JSON.stringify(id)));
  return [...(naming(doc.rsvp) ? ["Your reply links or their questions"] : []), ...(naming([doc.shots, doc.cast]) ? ["Your group shots"] : [])];
}
