import type { PersonRecord } from "@/lib/accounts/store";

/** The couple's own addresses on the wedding, ready for a `mailto:`; "" when neither has joined. */
export const coupleTo = (people: Pick<PersonRecord, "role" | "email">[]): string =>
  people
    .filter((p) => p.role === "partner" && p.email)
    .map((p) => p.email.replace(/[?&#%,;\s]/g, encodeURIComponent))
    .join(",");

/** A new message to the couple in the planner's own email app, or null when neither has joined the wedding. */
export function coupleMailto(people: Pick<PersonRecord, "role" | "email">[], names: string): string | null {
  const to = coupleTo(people);
  return to === "" ? null : `mailto:${to}?subject=${encodeURIComponent(names ? `Your wedding, ${names}` : "Your wedding")}`;
}
