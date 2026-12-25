import { z } from "zod";
import type { Client } from "./clients";

/** The jobs a planner does for every couple. `weeks` is before the wedding day; below zero is after it. */
export const recipeSchema = z.object({
  jobs: z.array(z.object({ id: z.uuid(), text: z.string().trim().min(1).max(300), weeks: z.number().int().min(-104).max(260) })).max(50),
});

export type Job = z.infer<typeof recipeSchema>["jobs"][number];

type Todo = Client["content"]["todos"][number];

/** The jobs a client does not have yet, as to-dos dated from their wedding day. */
export function dated(jobs: Job[], wedding: string, todos: Todo[]): Todo[] {
  const have = new Set(todos.map((todo) => todo.text.toLowerCase()));
  return jobs
    .filter((job) => !have.has(job.text.toLowerCase()))
    .map((job) => {
      const due = new Date(`${wedding}T12:00:00Z`);
      due.setUTCDate(due.getUTCDate() - job.weeks * 7);
      return { id: crypto.randomUUID(), text: job.text, due: due.toISOString().slice(0, 10), done: false, doneOn: "", theirs: false };
    });
}
