/**
 * Where a guest belongs: a group, a subgroup of one, or a family, which can
 * stand alone or sit in either. Seating keeps them; everything else offers and
 * names them through here, so they read the same everywhere.
 */

export type PlaceKind = "group" | "subgroup" | "family";

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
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
  { kind: "family", one: "family", many: "Families" },
];

/** Every place a guest can be put, by name. A subgroup whose group is gone is left out: Seating cannot put anyone in it. */
export function placesIn({ groups, subgroups, families }: Placed): Place[] {
  const place = (kind: PlaceKind, it: Named, group?: Named, subgroup?: Named): Place => ({
    id: it.id,
    kind,
    name: it.name,
    path: [group?.name, subgroup?.name, it.name].filter((name) => name !== undefined).join(" › "),
    ...(group ? { groupId: group.id } : {}),
    ...(subgroup ? { subgroupId: subgroup.id } : {}),
    ...(it.colour ? { colour: it.colour } : {}),
  });
  return [
    ...Object.values(groups).map((g) => place("group", g)),
    ...Object.values(subgroups)
      .filter((s) => s.parentGroupId && groups[s.parentGroupId])
      .map((s) => place("subgroup", s, groups[s.parentGroupId!])),
    ...Object.values(families).map((f) => place("family", f, groups[f.parentGroupId ?? ""], subgroups[f.parentSubgroupId ?? ""])),
  ].sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true, sensitivity: "base" }));
}

/** The closest place a guest is in: their family, else their subgroup, else their group, else "". */
export function placeOf(guest: { groupId: string | null; subgroupId: string | null; familyId: string | null }, places: readonly Place[]): string {
  return [guest.familyId, guest.subgroupId, guest.groupId].find((id) => id && places.some((p) => p.id === id)) ?? "";
}
