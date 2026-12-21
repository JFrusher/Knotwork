import { keepThroughHistory } from "@/lib/store/unhistoried";
import { emptyTally, moved, type Pending } from "./tally";

/** What has been counted and not yet written. A module's state, because edits are counted wherever they are made. */
let pending: Pending = emptyTally();

/** Counts one of the person's own edits. `before` and `after` are the raw documents either side of it. */
export function noteEdit(slices: string[], before: Record<string, unknown>, after: Record<string, unknown>): void {
  for (const slice of slices) {
    if (slice === "tally") continue;
    pending.edits[slice] = (pending.edits[slice] ?? 0) + 1;
  }
  if (slices.includes("guests")) {
    for (const id of moved(before["guests"], after["guests"])) pending.moves[id] = (pending.moves[id] ?? 0) + 1;
  }
  const versions = (raw: Record<string, unknown>): unknown[] => {
    const seating = raw["seating"];
    const list = typeof seating === "object" && seating !== null ? (seating as { snapshots?: unknown }).snapshots : undefined;
    return Array.isArray(list) ? list.map((s) => (s as { id?: unknown } | null)?.id) : [];
  };
  // By id, so a save at the cap of ten (which drops the oldest) still counts.
  if (slices.includes("seating") && versions(after).some((id) => !versions(before).includes(id))) pending.plans += 1;
}

export const noteUndo = (): void => {
  pending.undos += 1;
};

/** Counts `minutes` of work in `place` at `now`. */
export function noteMinutes(place: string, minutes: number, now: Date): void {
  pending.minutes[place] = (pending.minutes[place] ?? 0) + minutes;
  pending.byHour[now.getHours()]! += minutes;
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (!pending.days.includes(day)) pending.days.push(day);
}

/** Hands over what has been counted and starts again. */
export function takePending(): Pending {
  const taken = pending;
  pending = emptyTally();
  return taken;
}

/** The hours already spent are not an edit: undo does not give them back. */
keepThroughHistory((now, restored) => ({ ...restored, tally: now["tally"] }));
