/** True from the moment the page starts to go: a reload, a new address, a closed tab. */
let leaving = false;
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => (leaving = true));
  window.addEventListener("pageshow", () => (leaving = false));
}

/**
 * How the browser puts a caught error on record.
 *
 * Sentry hears by itself only about what nothing caught. An error a React
 * boundary or a `catch` dealt with reaches it through here or not at all.
 *
 * `where` and `what` are fixed words written in the code, never anything from
 * the wedding: they are sent as they are, while `scrubEvent` cuts anything
 * personal out of the error's own message.
 */
export function reportError(error: unknown, where: string): void {
  console.error(`[Knotwork] ${where}:`, error);
  // `fetch` fails with a TypeError when the page it is on goes away.
  if (leaving && error instanceof TypeError) return;
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error, { tags: { where } }));
}

/** Something that went wrong without throwing, such as a save the account refused. */
export function reportProblem(what: string): void {
  console.error(`[Knotwork] ${what}`);
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  // Grouped by its words: every one of these is sent from this same line.
  void import("@sentry/nextjs").then((Sentry) => Sentry.captureMessage(what, { level: "error", fingerprint: [what], tags: { problem: what } }));
}
