/**
 * What to offer before anything is asked, by the page you are on. Questions a
 * couple actually has there, answerable from what Charis is told.
 */
const BY_PAGE: Record<string, string[]> = {
  "/": ["What should I do next?", "What's left before the day?", "How many days to go?"],
  "/guests": ["Who hasn't replied yet?", "What dietary needs should the caterer know?", "How many are coming?"],
  "/seating": ["Who's still without a table?", "Are any tables over-full?", "Is anyone sat with someone they shouldn't be?"],
  "/stationery": ["Is everyone ready for place cards?", "Who still needs a table before I print?"],
  "/timeline": ["What's left to do?", "Is anything on the day missing a place?"],
  "/delegation": ["Which jobs have nobody on them?", "What's left to do?"],
  "/money": ["Am I on budget?", "What's left to do?"],
};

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
