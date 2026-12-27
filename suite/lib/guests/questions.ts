import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests, readSeating } from "@/lib/model/slices";
import { dining } from "@/lib/rsvp/dining";

/**
 * The questions that introduce households, groups and subgroups, each asked
 * only when its answer is useful. `skipped` holds what the couple has waved away.
 */
export type Question =
  | { kind: "household"; key: string; surname: string; ids: string[]; names: string[] }
  | { kind: "group"; key: string; people: Array<{ id: string; name: string }> }
  | { kind: "subgroup"; key: string; groupId: string; group: string; seats: number; people: Array<{ id: string; name: string }> };

const person = (g: { id: string; knownAs: string; firstName: string; lastName: string }) => ({ id: g.id, name: g.knownAs.trim() || `${g.firstName} ${g.lastName}`.trim() });

/** Shared surnames with no household yet. Plus-ones follow their host, so they are not counted. */
export function householdQuestion(doc: Knotwork, skipped: ReadonlySet<string>): Question | null {
  const bySurname = new Map<string, Array<ReturnType<typeof readGuests>[string]>>();
  for (const guest of Object.values(readGuests(doc))) {
    const surname = guest.lastName.trim();
    if (!surname || guest.familyId || guest.plusOneOf) continue;
    bySurname.set(surname.toLowerCase(), [...(bySurname.get(surname.toLowerCase()) ?? []), guest]);
  }
  for (const [lower, people] of bySurname) {
    const key = `household:${lower}`;
    if (people.length > 1 && !skipped.has(key)) return { kind: "household", key, surname: people[0]!.lastName.trim(), ids: people.map((g) => g.id), names: people.map((g) => person(g).name) };
  }
  return null;
}

/** First "who should sit together", then, only for a group too big for any table, "who is closest". */
export function seatingQuestion(doc: Knotwork, skipped: ReadonlySet<string>): Question | null {
  const { groups, subgroups, tables } = readSeating(doc);
  const guests = dining(doc);
  if (guests.length < 2) return null;
  if (Object.keys(groups).length === 0) return skipped.has("group") ? null : { kind: "group", key: "group", people: guests.map(person) };
  const seats = Math.max(0, ...Object.values(tables).map((t) => t.capacity));
  if (seats === 0) return null;
  for (const group of Object.values(groups)) {
    const key = `subgroup:${group.id}`;
    const people = guests.filter((g) => g.groupId === group.id);
    if (people.length > seats && !skipped.has(key) && !Object.values(subgroups).some((s) => s.parentGroupId === group.id))
      return { kind: "subgroup", key, groupId: group.id, group: group.name, seats, people: people.map(person) };
  }
  return null;
}
