/**
 * What a counted page view says about the page: its route, and nothing else.
 *
 * The hosted instance counts page views with Vercel Web Analytics, which
 * records the address it is given. Twelve pages carry something in their path
 * that is nobody else's business — a guest link, a supplier's link, a
 * helper's link, an RSVP link, a wedding website's link, an invitation, a quote's link, a venue's page, a wedding's id and a bill's id, and a supplier's or venue's own view of a booking — and any page can carry a
 * query. So the
 * address is cut to the route before it leaves: the token becomes its name,
 * and everything after `?` or `#` goes. The Privacy Policy says exactly this.
 */
const PRIVATE_SEGMENTS: ReadonlyArray<[prefix: string, name: string]> = [
  ["/seat/", "[token]"],
  ["/business/supplier/weddings/", "[token]"],
  ["/business/venue/weddings/", "[token]"],
  ["/supplier/card/", "[token]"],
  ["/supplier/", "[token]"],
  ["/venue/", "[token]"],
  ["/helper/", "[token]"],
  ["/rsvp/", "[token]"],
  ["/site/", "[token]"],
  ["/invite/", "[token]"],
  ["/open/", "[wedding]"],
  ["/weddings/bill/", "[bill]"],
  ["/quote/", "[token]"],
];

/**
 * Pages with a segment in their address that is public and worth counting
 * as it is: which post was read. Named here so the test can tell a page
 * meant to be counted whole from one that was forgotten.
 */
export const PUBLIC_ROUTES: readonly string[] = ["blog/[slug]", "p/[slug]"];

export function countedUrl(url: string): string {
  const parsed = new URL(url);
  const path = parsed.pathname;
  // A supplier's own editor has nothing private in its address.
  const hidden = path === "/supplier/card" ? undefined : PRIVATE_SEGMENTS.find(([prefix]) => path.startsWith(prefix));
  return `${parsed.origin}${hidden ? `${hidden[0]}${hidden[1]}` : path}`;
}
