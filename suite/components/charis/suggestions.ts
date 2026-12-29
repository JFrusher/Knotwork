/**
 * What to offer before anything is asked, by the page you are on. Questions a
 * couple actually has there, answerable from what Charis is told.
 */
const BY_PAGE: Record<string, string[]> = {
  "/": ["What should I do next?", "What's left before the day?", "How many days to go?"],
  "/guests": ["Who hasn't replied yet?", "What dietary needs should the caterer know?", "How many are coming?"],
  "/seating": ["Who's still without a table?", "Are any tables over-full?", "Is anyone sat with someone they shouldn't be?"],
  "/stationery": ["Help us find our style", "Is everyone ready for place cards?", "Who still needs a table before I print?"],
  "/timeline": ["What's left to do?", "Is anything on the day missing a place?"],
  "/delegation": ["Which jobs have nobody on them?", "What's left to do?"],
  "/website": ["Fill in what you already know, and ask me the rest", "What should our website say that it doesn't yet?"],
  "/money": ["Am I on budget?", "What's left to do?"],
  "/checklist": ["What should we do this week?", "Which tasks has nobody got?"],
  "/group-shots": ["Which photos are left to take?", "Who is in no group photo?"],
  "/ceremony": ["Who walks, and in what order?", "Is anything missing from the ceremony?"],
  "/boxes": ["Which boxes has nobody got?", "What is still to pack?"],
  "/tables": ["Lay every table simply", "What goes on each table?", "Which tables are not laid yet?"],
  "/bar": ["How much will the drinks cost?", "Am I on budget?"],
};

/** A venue is not getting married: these are the only openers it sees. */
export const VENUE_SUGGESTIONS = ["How do I put a layout on my page?", "What should my venue page say?", "Check my page for anything missing"];

const ANYWHERE = ["What should I do next?", "What's left before the day?"];

export function suggestionsFor(pathname: string): string[] {
  const page = `/${pathname.split("/")[1] ?? ""}`;
  return BY_PAGE[page] ?? ANYWHERE;
}

/** The page's name, as Charis is told it. */
export function pageName(pathname: string): string {
  const page = pathname.split("/")[1];
  return page ? page.replace(/-/g, " ") : "front";
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The message to offer next, greyed out in the box: what she suggested after her last answer, else the first
 * question for this page not yet asked in this conversation. With words already typed, the first such question they begin, so the rest can be
 * completed. Null when there is nothing to offer.
 */
export function nextMessage(draft: string, asked: readonly string[], pathname: string, follow: string | null = null): string | null {
  // Her own suggestion, from the answer just given, comes before the page's.
  const fresh = [...(follow ? [follow] : []), ...suggestionsFor(pathname), ...ANYWHERE].filter((text) => !asked.some((a) => same(a, text)));
  if (draft.length === 0) return fresh[0] ?? null;
  const typed = draft.toLowerCase();
  return fresh.find((text) => text.length > draft.length && text.toLowerCase().startsWith(typed)) ?? null;
}

/**
 * Walking back through what was sent, as in a terminal. `at` is how far back (0: not walking).
 * Up goes to an earlier message, down to a later one and, past the newest, back to what was being typed.
 */
export function walk(sent: readonly string[], at: number, direction: "up" | "down"): number {
  if (at < 0 || at > sent.length) return 0;
  return direction === "up" ? Math.min(at + 1, sent.length) : Math.max(at - 1, 0);
}
