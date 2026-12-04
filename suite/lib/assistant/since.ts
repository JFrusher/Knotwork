import type { Knotwork } from "@jfrusher/knotwork";
import { isTask } from "@/lib/checklist/checklist";
import { readCrew, readGuests } from "@/lib/model/slices";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * What changed in the wedding between two versions, in a few plain lines: for
 * "since you were last here". Counts only, worked out here, nothing sent.
 */
export function changes(before: Knotwork, now: Knotwork): string[] {
  const lines: string[] = [];
  const was = new Map(readCrew(before).jobs.filter(isTask).map((task) => [task.id, task]));
  const tasks = readCrew(now).jobs.filter(isTask);
  const ticked = tasks.filter((task) => task.status === "done" && was.has(task.id) && was.get(task.id)!.status !== "done").length;
  const added = tasks.filter((task) => !was.has(task.id)).length;
  if (ticked) lines.push(`${plural(ticked, "task")} ticked off`);
  if (added) lines.push(`${plural(added, "new task")} on the checklist`);

  const guestsBefore = readGuests(before);
  const guests = Object.values(readGuests(now));
  const replied = guests.filter((g) => g.rsvpStatus !== "pending" && guestsBefore[g.id]?.rsvpStatus === "pending");
  const yes = replied.filter((g) => g.rsvpStatus === "confirmed").length;
  if (replied.length) lines.push(`${plural(replied.length, "new reply", "new replies")}: ${yes} yes, ${replied.length - yes} no`);
  const joined = guests.filter((g) => !guestsBefore[g.id]).length;
  const left = Object.keys(guestsBefore).filter((id) => !guests.some((g) => g.id === id)).length;
  if (joined) lines.push(`${plural(joined, "guest")} added`);
  if (left) lines.push(`${plural(left, "guest")} taken off the list`);
  const seated = guests.filter((g) => g.assignedTableId && guestsBefore[g.id] && !guestsBefore[g.id]!.assignedTableId).length;
  if (seated) lines.push(`${plural(seated, "guest")} given a table`);
  return lines;
}
