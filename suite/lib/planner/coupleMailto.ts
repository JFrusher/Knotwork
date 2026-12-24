import type { PersonRecord } from "@/lib/accounts/store";

/** A new message to the couple in the planner's own email app, or null when neither has joined the wedding. */
export function coupleMailto(people: Pick<PersonRecord, "role" | "email">[], names: string): string | null {
  const to = people.filter((p) => p.role === "partner" && p.email).map((p) => p.email.replace(/[?&#%,;\s]/g, encodeURIComponent));
  return to.length === 0 ? null : `mailto:${to.join(",")}?subject=${encodeURIComponent(names ? `Your wedding, ${names}` : "Your wedding")}`;
}
