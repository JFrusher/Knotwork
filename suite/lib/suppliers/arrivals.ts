import type { Team } from "@/lib/model/types";

type Supplier = Pick<Team, "tag" | "arrivalMin">;
interface Detail {
  tag: string;
  displayName?: string;
  phone?: string;
  arrivalMin?: number | null;
}

/** When a supplier arrives: as their card says or, until it says, as was once typed against their tag in the Timeline. */
export function arrivalOf(team: Supplier, details: readonly Detail[]): number | null {
  if (team.arrivalMin !== undefined) return team.arrivalMin;
  return details.find((detail) => detail.tag === team.tag)?.arrivalMin ?? null;
}

/** The Timeline's tag details with the arrivals the suppliers' cards have, for what is read by tag. */
export function withArrivals<D extends Detail>(details: readonly D[], teams: readonly Supplier[]): Array<D | Detail> {
  const known = new Set(details.map((detail) => detail.tag));
  return [
    ...details.map((detail) => {
      const team = teams.find((entry) => entry.tag === detail.tag);
      return team ? { ...detail, arrivalMin: arrivalOf(team, details) } : detail;
    }),
    ...teams.flatMap(({ tag, arrivalMin }) => (tag !== null && !known.has(tag) && arrivalMin != null ? [{ tag, arrivalMin }] : [])),
  ];
}

/** A supplier's name, phone and arrival: as their card says or, where it says nothing yet, as was once typed against their tag in the Timeline. */
export function cardOf(team: Supplier & Pick<Team, "name" | "phone">, details: readonly Detail[]): { displayName: string; phone: string; arrivalMin: number | null } {
  const typed = details.find((detail) => detail.tag === team.tag);
  return {
    // A card made from a tag is called by the tag until someone names it.
    displayName: (team.name === team.tag ? typed?.displayName : "") || team.name,
    phone: team.phone || (typed?.phone ?? ""),
    arrivalMin: arrivalOf(team, details),
  };
}

/** The Timeline's tag details with what the suppliers' cards say, for what is printed or published by tag. */
export function withCards<D extends Detail>(details: readonly D[], teams: ReadonlyArray<Parameters<typeof cardOf>[0]>): Array<D | Detail> {
  const tags = new Set([...details, ...teams].flatMap(({ tag }) => (tag === null ? [] : [tag])));
  return [...tags].map((tag) => {
    const team = teams.find((entry) => entry.tag === tag);
    return { ...details.find((detail) => detail.tag === tag), tag, ...(team && cardOf(team, details)) };
  });
}
