import type { Knotwork } from "@jfrusher/knotwork";
import { guestName, readGuests, readSeating } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";

/**
 * Who shares an invitation: a Seating family, and a plus-one with their host.
 * Someone in no family is a household of their own, so nobody goes without.
 */
export function householdId(guest: Guest, all: Record<string, Guest>): string {
  const host = all[guest.plusOneOf ?? ""] ?? guest;
  return host.familyId ?? host.id;
}

/**
 * The household's address: a post goes to all of them, so anyone's counts.
 * The guest's own first, so someone moved in from elsewhere reads as they were typed.
 */
export function householdAddress(guest: Guest, all: Record<string, Guest>): string {
  if (guest.postalAddress) return guest.postalAddress;
  const home = householdId(guest, all);
  return Object.values(all).find((other) => other.postalAddress && householdId(other, all) === home)?.postalAddress ?? "";
}

export interface HouseholdNames {
  /** "Ada, Grace and Tom Byron". */
  everyone: string;
  /** "The Byron family", or the name itself for one person or a family with none. */
  family: string;
  /** The family, with everyone on the line below. */
  both: string;
}

/** What an invitation calls the household these guests make up. */
export function householdNames(doc: Knotwork, guests: Guest[]): HouseholdNames {
  const { families } = readSeating(doc);
  const all = readGuests(doc);
  const home = families[guests[0] ? householdId(guests[0], all) : ""];
  // As the family lists them, which is the couple's own order; a plus-one straight after their host.
  const at = (guest: Guest) => {
    const place = home?.memberIds.indexOf(all[guest.plusOneOf ?? ""]?.id ?? guest.id) ?? -1;
    return place === -1 ? Infinity : place;
  };
  const people = [...guests].sort((a, b) => (at(a) === at(b) ? Number(Boolean(a.plusOneOf)) - Number(Boolean(b.plusOneOf)) : at(a) - at(b)));

  const everyone = together(people);
  const called = home?.name.trim();
  // "Household" ("Family" in older weddings) is what Seating calls one nobody has named, which is no name to invite people by.
  if (!called || called === "Family" || called === "Household" || people.length < 2) return { everyone, family: everyone, both: everyone };
  // "Byron" is how the couple file them; "The Byron family" is how they are invited. Anything longer is as they wrote it.
  const family = people.some((guest) => guest.lastName.trim().toLowerCase() === called.toLowerCase()) ? `The ${called} family` : called;
  return { everyone, family, both: `${family}\n${everyone}` };
}

/** Names in one phrase, a shared surname said once. Someone known by a name of their own keeps it whole. */
function together(people: Guest[]): string {
  const bySurname = new Map<string, string[]>();
  // Someone added with no name yet has nothing to say here.
  for (const guest of people.filter((g) => g.knownAs.trim() || guestName(g))) {
    const last = guest.knownAs.trim() || !guest.firstName.trim() ? "" : guest.lastName.trim();
    const first = guest.knownAs.trim() || (last ? guest.firstName.trim() : guestName(guest));
    // Without a surname to share, each stands alone.
    const key = last || `\n${guest.id}`;
    bySurname.set(key, [...(bySurname.get(key) ?? []), first]);
  }
  return list([...bySurname].map(([last, firsts]) => (last.startsWith("\n") ? firsts[0]! : `${list(firsts)} ${last}`)));
}

const list = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
