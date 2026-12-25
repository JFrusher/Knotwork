import { z } from "zod";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { partnersIn } from "@/lib/accounts/enquiryHandover";
import { withoutContacts } from "@/lib/assistant/guard";
import type { Client } from "./clients";
import type { Due } from "./fortnight";

/** A question about every couple at once: what the front page already lists, with couples as codes. */
export const askSchema = z.object({
  today: z.iso.date(),
  question: z.string().trim().min(1).max(1000),
  couples: z.array(z.object({ code: z.string().regex(/^W\d+$/), date: z.string().max(10), due: z.array(z.string().max(300)).max(50) })).max(200),
});
export type Ask = z.infer<typeof askSchema>;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * What is sent, with every couple's names and every contact detail taken out here
 * in the browser, and `reveal` to put the names back into her answer.
 * `due` is the front page's own list, so she and it cannot disagree.
 */
export function askAbout(weddings: WeddingListingWithState[], clients: Client[], due: Due[], today: string, question: string) {
  const couples = [
    ...weddings.filter((w) => w.role !== "partner").map((w) => ({ id: w.weddingId, name: w.names, date: w.date })),
    ...clients
      .filter((c) => !c.weddingId && c.content.stage !== "lost" && !c.content.archived)
      .map((c) => ({ id: c.id, name: c.content.name, date: c.content.date })),
  ].map((couple, i) => ({ ...couple, code: `W${i + 1}` }));

  // Whole names before single ones, or "Ivy and Jo" would become two codes.
  const named = couples
    .flatMap((c) => [c.name, ...partnersIn(c.name)].map((name) => ({ name: name.trim(), code: c.code })))
    .filter((n) => n.name)
    .sort((a, b) => b.name.length - a.name.length);
  const hide = (text: string) =>
    withoutContacts(named.reduce((out, n) => out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(n.name)}(?![\\p{L}\\p{N}])`, "giu"), n.code), text));

  const codeOf = (item: Due) => {
    const id = "weddingId" in item.at ? item.at.weddingId : (item.at.client.weddingId ?? item.at.client.id);
    return couples.find((c) => c.id === id)?.code;
  };
  return {
    sent: {
      today,
      question: hide(question),
      couples: couples.map((c) => ({ code: c.code, date: c.date, due: due.filter((item) => codeOf(item) === c.code).map((item) => hide(item.text).slice(0, 300)) })),
    } satisfies Ask,
    reveal: (answer: string) => answer.replace(/\bW\d+\b/g, (code) => couples.find((c) => c.code === code)?.name || code),
  };
}
