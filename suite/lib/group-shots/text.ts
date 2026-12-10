import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import { resolveMembers } from "@/lib/cast/resolve";
import type { CastSlice, Guest, Seating, Shots } from "@/lib/model/types";

/** The group-shot list as readable, ordered text for a group chat. */
export function shotListText(
  shots: Shots,
  guests: Record<string, Guest>,
  seating: Seating,
  cast: CastSlice,
  event: Pick<WeddingEvent, "coupleNames" | "partners">,
): string {
  const lines = [event.coupleNames ? `Group shots — ${event.coupleNames}` : "Group shots"];
  let number = 0;

  for (const section of shots.sections) {
    lines.push("", section.name);
    for (const shot of section.shots) {
      number += 1;
      const resolved = resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, event);
      lines.push(
        `${number}. ${resolved.label}${resolved.people.length > 0 ? ` — ${resolved.people.map((person) => person.name).join(", ")}` : ""}`,
      );
      if (shot.notes.trim()) lines.push(`   Notes: ${shot.notes.trim()}`);
    }
  }

  return lines.join("\n");
}
