import type { Team } from "@/lib/model/types";

type Supplier = Pick<Team, "tag" | "arrivalMin">;
interface Detail {
  tag: string;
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
