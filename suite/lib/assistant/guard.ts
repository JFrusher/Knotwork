/**
 * Contact details, wherever they are in what is about to go to the model.
 *
 * The server's check on what the browser sends. The browser already leaves
 * these out (`assistantContext`), so a match here means that went wrong or the
 * person typed one into the chat: either way the request is refused rather than
 * cleaned, so nobody believes it was sent when it was not.
 */
const PATTERNS: Array<[kind: string, pattern: RegExp]> = [
  // Each part is bounded (an address is at most 64 before the @ and 255 after the dot; the first domain label can only be reached through an @, so it needs none): an open "+" rescans a long run of letters from every starting letter, and 190,000 letters took 17 seconds.
  ["an email address", /[\p{L}\p{N}_.+'’-]{1,64}@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_.-]{1,255}/u],
  // The whole of it, or taking it out would leave where it goes. "bit.ly/abc" is one too.
  ["a link", /\bhttps?:\/\/\S*|\bwww\.\S+|\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,4}\.[a-z]{2,24}\/\S*/i],
  // Ten or more digits, allowing the separators people write numbers with. A date is eight.
  ["a phone number", /\+?\d(?:[\s().-]*\d){9,}/],
  ["a postcode", /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i],
];

/** What kind of contact detail `text` holds, or null for none. */
export function contactDetails(text: string): string | null {
  // A date's eight digits would otherwise run on into the next number as a phone.
  const undated = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  for (const [kind, pattern] of PATTERNS) if (pattern.test(undated)) return kind;
  return null;
}

/** `text` with every contact detail taken out: what the person typed or pasted goes, its addresses and numbers stay in the browser. */
export function withoutContacts(text: string): string {
  // Dates are kept whole, as above: split them out, clean between them.
  return text
    .split(/(\b\d{4}-\d{2}-\d{2}\b)/)
    .map((part, i) => (i % 2 === 1 ? part : PATTERNS.reduce((out, [, pattern]) => out.replace(new RegExp(pattern.source, `${pattern.flags}g`), "(removed)"), part)))
    .join("");
}
