import { toCsv } from "@/lib/data/csv";
import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import type { Cast, CustomRole, Guest, Seating, ShotSection } from "@/lib/model/types";
import { coming, resolveMembers } from "@/lib/cast/resolve";

/** Section, number, shot, the resolved names, and the note. The sheet a photographer prints. */
export function shotListCsv(
  sections: ShotSection[],
  guests: Record<string, Guest>,
  seating: Seating,
  cast: Cast,
  customRoles: CustomRole[],
  names: Pick<WeddingEvent, "partners">,
): string {
  const headers = ["Section", "No", "Shot", "People", "Notes"];
  const rows: string[][] = [];
  let number = 0;

  for (const section of sections) {
    for (const shot of section.shots) {
      number += 1;
      const resolved = resolveMembers(shot, guests, seating, cast, customRoles, names);
      rows.push([section.name, String(number), resolved.label, coming(resolved.people).map((p) => p.name).join(", "), shot.notes]);
    }
  }

  return toCsv(headers, rows);
}
