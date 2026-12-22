import type { Knotwork } from "@jfrusher/knotwork";
import { readGuests } from "@/lib/model/slices";
import { inScope } from "./form";
import { rsvpUrl } from "./links";
import { readRsvp, readSecret } from "./settings";
import type { RsvpLink } from "./store";

/** Where a guest's answer key is kept once worked out: one per wedding secret and guest. */
export const keyId = (secret: string, guestId: string) => `${secret}:${guestId}`;

/**
 * The reply link to print for these guests (one, or a card's several): the
 * oldest published link that is for all of them, opening on their household
 * when they share one, and on the person when only one of them answers. Empty when no link is
 * for them, so a card never carries a link that would not list their name.
 */
export function personalLink(doc: Knotwork, guestIds: string[], links: RsvpLink[], keys: ReadonlyMap<string, string>, origin: string): string {
  const all = readGuests(doc);
  const named = guestIds.map((id) => all[id]);
  if (named.length === 0 || named.some((guest) => guest === undefined)) return "";
  // A plus-one answers through their host, so their card carries the host's link.
  const guests = [...new Map(named.map((g) => g!.plusOneOf && all[g!.plusOneOf] ? all[g!.plusOneOf]! : g!).map((g) => [g.id, g])).values()];
  const settings = readRsvp(doc).links;
  const link = [...links]
    // A link that has stopped taking answers would print a card that opens on "Replies have closed".
    .filter((l) => !(l.closesAt && !l.acceptsLate && Date.parse(l.closesAt) < Date.now()))
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    .find((l) => settings[l.linkId] && guests.every((g) => inScope(g, settings[l.linkId]!.scope)));
  if (!link) return "";
  const households = new Set(guests.map((g) => g.familyId));
  const household = households.size === 1 ? [...households][0] : null;
  // One person to answer, for themselves and any plus-one: straight to them.
  const person = guests.length === 1 && named.includes(guests[0]!) ? keys.get(keyId(readSecret(doc) ?? "", guests[0]!.id)) : undefined;
  return rsvpUrl(link, origin, { ...(household ? { household } : {}), ...(person ? { person } : {}) });
}
