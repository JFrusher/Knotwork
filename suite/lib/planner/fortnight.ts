import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { daysUntil, longDate } from "@/lib/dates";
import { pounds } from "@/lib/money/pounds";
import type { Words } from "@/lib/words/words";
import type { Client } from "./clients";

export interface Due {
  key: string;
  /** Whose it is. */
  who: string;
  text: string;
  /** Where it is dealt with: a page of their wedding, or the planner's own record. */
  at: { weddingId: string; href: string } | { client: Client };
}

const DAYS = 14;

/**
 * Across every client, what needs the planner now: suppliers who have not
 * confirmed, then the rest wedding by wedding, then the planner's own fees and
 * to-dos by date. Weddings already past are left alone; their fees and to-dos
 * are not, since a fee can still be owed.
 */
export function fortnight(weddings: WeddingListingWithState[], clients: Client[], today: string, words: Words): Due[] {
  const coming = weddings
    .filter((w) => w.role !== "partner" && (w.date === "" || w.date >= today))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  const theirs = coming.flatMap((w) =>
    w.state.pressing.map((item) => ({
      key: `${w.weddingId}:${item.id}`,
      who: w.names || "A wedding with no names yet",
      text: item.message,
      at: { weddingId: w.weddingId, href: item.href },
      suppliers: item.id === "unconfirmed-teams",
    })),
  );

  const soon = (due: string) => due !== "" && daysUntil(due, today) <= DAYS;
  const own = clients
    .filter((client) => client.content.stage !== "lost" && !client.content.archived)
    .flatMap((client) => {
      const { content } = client;
      const fees = (["deposit", "balance"] as const)
        .filter((key) => !content[key].paid && content[key].amount > 0 && soon(content[key].due))
        .map((key) => ({ key, due: content[key].due, text: `Your ${key} of ${pounds(content[key].amount)}` }));
      const todos = content.todos.filter((t) => !t.done && soon(t.due)).map((t) => ({ key: t.id, due: t.due, text: t.text }));
      return [...fees, ...todos].map((item) => ({
        key: `${client.id}:${item.key}`,
        who: content.name || "A wedding with no names yet",
        text: `${item.text}, ${daysUntil(item.due, today) < 0 ? "was due" : "due"} ${longDate(item.due, words)}`,
        at: { client },
        due: item.due,
      }));
    })
    .sort((a, b) => a.due.localeCompare(b.due));

  return [...theirs.filter((i) => i.suppliers), ...theirs.filter((i) => !i.suppliers), ...own].map(({ key, who, text, at }) => ({ key, who, text, at }));
}
