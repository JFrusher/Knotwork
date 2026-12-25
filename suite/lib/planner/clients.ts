import { z } from "zod";

const day = z.union([z.literal(""), z.iso.date()]);
const amount = z.number().min(0).max(10_000_000);
const payment = z.object({ amount, due: day, paid: z.boolean() });

/** What a planner keeps about a client, apart from the wedding itself. */
export const clientSchema = z.object({
  id: z.uuid(),
  /** Null until there is a wedding: an enquiry. */
  weddingId: z.uuid().nullable(),
  /** The save this was read from; 0 before the first. */
  version: z.number().int().min(0),
  content: z.object({
    // A wedding's own names are copied here, and they have no limit of their own.
    name: z.string().trim().max(500),
    stage: z.enum(["enquiry", "booked", "lost"]),
    date: day,
    contact: z.string().max(500),
    notes: z.string().max(10_000),
    deposit: payment,
    balance: payment,
    commission: amount,
    /** Spent on them so far, to set the fee against. Records from before have none. */
    hours: z.number().min(0).max(100_000).default(0),
    /** One way, to the venue. */
    miles: z.number().min(0).max(10_000).default(0),
    travelMinutes: z.number().min(0).max(10_000).default(0),
    /** Finished with: off the lists, still in the money. */
    archived: z.boolean().default(false),
    todos: z.array(z.object({ id: z.uuid(), text: z.string().trim().min(1).max(300), due: day, done: z.boolean(), doneOn: day.default(""), theirs: z.boolean().default(false) })).max(100),
  }),
});

export type Client = z.infer<typeof clientSchema>;

export function newClient(weddingId: string | null, name: string): Client {
  const unpaid = { amount: 0, due: "", paid: false };
  return {
    id: crypto.randomUUID(),
    weddingId,
    version: 0,
    content: { name, stage: weddingId ? "booked" : "enquiry", date: "", contact: "", notes: "", deposit: unpaid, balance: unpaid, commission: 0, hours: 0, miles: 0, travelMinutes: 0, archived: false, todos: [] },
  };
}

/** To-dos from typed or pasted meeting notes: one a line, any bullet taken off. */
export function todosFrom(notes: string, due: string, theirs: boolean): Client["content"]["todos"] {
  return notes
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)]\s)\s*/, "").trim())
    .filter(Boolean)
    .map((text) => ({ id: crypto.randomUUID(), text: text.slice(0, 300), due, done: false, doneOn: "", theirs }));
}
