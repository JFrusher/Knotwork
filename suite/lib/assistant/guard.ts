/**
 * Contact details, wherever they are in what is about to go to the model.
 *
 * The server's check on what the browser sends. The browser already leaves
 * these out (`assistantContext`), so a match here means that went wrong or the
 * person typed one into the chat: either way the request is refused rather than
 * cleaned, so nobody believes it was sent when it was not.
 */
const PATTERNS: Array<[kind: string, pattern: RegExp]> = [
  ["an email address", /[\w.+-]+@[\w-]+\.[\w.-]+/],
  ["a link", /\bhttps?:\/\/|\bwww\.\S/i],
  // Ten or more digits, allowing the separators people write numbers with. A date is eight.
  ["a phone number", /\+?\d(?:[\s().-]*\d){9,}/],
  ["a postcode", /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i],
];

/** What kind of contact detail `text` holds, or null for none. */
export function contactDetails(text: string): string | null {
  for (const [kind, pattern] of PATTERNS) if (pattern.test(text)) return kind;
  return null;
}
