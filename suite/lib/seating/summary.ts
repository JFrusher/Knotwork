export interface Company {
  guests: Record<string, { firstName?: string; lastName?: string; familyId?: string | null; subgroupId?: string | null; groupId?: string | null }>;
  families: Record<string, { name: string }>;
  subgroups: Record<string, { name: string }>;
  groups: Record<string, { name: string }>;
}

const SHARE = 0.6;

/** "Frusher" or "Frusher family" as a household: "The Frushers". A name already starting "The" stays as it is. */
function household(name: string): string {
  const bare = name.replace(/\s+family$/i, "").trim();
  if (/^the\s/i.test(bare)) return bare;
  return `The ${bare}${/(s|x|z|ch|sh)$/i.test(bare) ? "es" : "s"}`;
}

/** The most common value among `values` and how many have it. */
function most(values: string[]): [value: string, count: number] | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0] ?? null;
}

/**
 * What to call the people at a table, from who they are to each other: a
 * household ("The Frushers"), a subgroup ("Flatmates"), a group ("Uni friends"), two groups together
 * ("Uni & Work"), one guest by name, else how many. Worked out here from the
 * lists, not by a model: the same people always get the same name.
 */
export function tableTitle(ids: readonly string[], c: Company): string {
  const people = ids.flatMap((id) => (c.guests[id] ? [c.guests[id]!] : []));
  if (people.length === 0) return "";
  // A guest just added has no name yet: still a title, not a blank badge.
  if (people.length === 1) return [people[0]!.firstName, people[0]!.lastName].filter(Boolean).join(" ") || "1 guest";
  const need = Math.ceil(people.length * SHARE);

  const family = most(people.flatMap((p) => (p.familyId && c.families[p.familyId] ? [p.familyId] : [])));
  if (family && family[1] >= Math.max(2, need)) return household(c.families[family[0]]!.name);

  const subgroup = most(people.flatMap((p) => (p.subgroupId && c.subgroups[p.subgroupId] ? [p.subgroupId] : [])));
  if (subgroup && subgroup[1] >= Math.max(2, need)) return c.subgroups[subgroup[0]]!.name;

  const groupIds = people.flatMap((p) => (p.groupId && c.groups[p.groupId] ? [p.groupId] : []));
  const group = most(groupIds);
  if (group && group[1] >= need) return c.groups[group[0]]!.name;

  const [first, second] = [...new Set(groupIds)].sort((a, b) => groupIds.filter((g) => g === b).length - groupIds.filter((g) => g === a).length || (a < b ? -1 : 1));
  if (first && second && groupIds.filter((g) => g === first || g === second).length >= need) return `${c.groups[first]!.name} & ${c.groups[second]!.name}`;
  return `${people.length} guests`;
}
