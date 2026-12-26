import type { Plan } from "./score.js";

/**
 * The strongest tie a guest has at their table, in a few words: the guest they
 * came with, someone they should sit with, family, group, or just a seat.
 * `groupNames` is group id to its name, for "with 2 from Uni".
 */
export function whyAt(plan: Plan, guestId: string, mates: readonly string[], groupNames: Record<string, string>): string {
  const guest = plan.guests.get(guestId)!;
  const people = mates.map((id) => plan.guests.get(id)).filter((p) => p !== undefined);
  const together = new Set(plan.constraints.filter((c) => c.kind === "together" && c.guestIds.includes(guestId)).flatMap((c) => c.guestIds));
  const apart = plan.constraints.some((c) => c.kind === "apart" && c.guestIds.includes(guestId));
  const family = guest.familyId ? people.filter((p) => p.familyId === guest.familyId).length : 0;
  const group = guest.groupId ? people.filter((p) => p.groupId === guest.groupId).length : 0;
  if (people.some((p) => p.id === guest.plusOneOf || p.plusOneOf === guest.id)) return guest.plusOneOf ? "with the guest they're coming with" : "with their plus-one";
  if (people.some((p) => together.has(p.id))) return "with someone they should sit with";
  if (family > 0) return `with ${family} of their family`;
  if (group > 0) return `with ${group} from ${groupNames[guest.groupId!] ?? "their group"}`;
  return apart ? "has room, away from anyone to keep apart" : "has room";
}
