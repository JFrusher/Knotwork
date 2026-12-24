import { z } from "zod";

/*
 * What an invite says about itself before anyone has signed in. It travels in
 * the link's fragment, which a browser never sends to a server.
 */
const greetingSchema = z.object({
  names: z.string().max(200),
  date: z.union([z.literal(""), z.iso.date()]),
  from: z.string().max(100),
});

export type Greeting = z.infer<typeof greetingSchema>;

/** Cut to fit, since one over-long detail would lose the whole greeting. */
export const withGreeting = (link: string, { names, date, from }: Greeting): string =>
  `${link}#${new URLSearchParams({ names: names.slice(0, 200), date, from: from.slice(0, 100) })}`;

/** Null for a link without one, or with one that is not whole. */
export function readGreeting(hash: string): Greeting | null {
  const read = greetingSchema.safeParse(Object.fromEntries(new URLSearchParams(hash.slice(1))));
  return read.success ? read.data : null;
}
