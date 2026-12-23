import { addPerson, addTask, patchJob, removeJob } from "@/lib/model/crewActions";
import type { Crew, Job } from "@/lib/model/types";
import type { Readiness } from "@/lib/model/readiness";

/** The task a next step was planned as: found by its id, so the wording can change. */
const taskId = (itemId: string) => `next-${itemId}`;

export const plannedTask = (crew: Crew, itemId: string): Job | undefined =>
  crew.jobs.find((job) => job.id === taskId(itemId) && job.status !== "done");

/** The crew with the step as a task, for `who` (a person's id, a name not in the crew yet, or "" for the couple's own) by `dueOn`. */
export function planNext(crew: Crew, item: Pick<Readiness, "id" | "message">, who: string, dueOn: string): Crew {
  // A step planned before, ticked off, and wanted again: one task, not two.
  let next = addTask(removeJob(crew, taskId(item.id)), item.message, dueOn);
  next = patchJob(next, next.jobs.at(-1)!.id, { id: taskId(item.id) });
  if (!who) return next;
  if (!next.people.some((person) => person.id === who)) next = addPerson(next, who, null);
  const person = next.people.find((p) => p.id === who) ?? next.people.at(-1)!;
  return patchJob(next, taskId(item.id), { personIds: [person.id] });
}
