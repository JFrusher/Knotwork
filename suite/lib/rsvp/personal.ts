import type { Knotwork } from "@jfrusher/knotwork";
import { readGuests } from "@/lib/model/slices";
import { inScope } from "./form";
import { rsvpUrl } from "./links";
import { readRsvp } from "./settings";
import type { RsvpLink } from "./store";

/** Where a guest's answer key is kept once worked out: one per link and guest. */
export const keyId = (linkId: string, guestId: string) => `${linkId}:${guestId}`;

/**
 * The reply link to print for these guests (one, or a card's several): the
 * oldest published link that is for all of them, opening on their household
 * when they share one, and on the person when it is one. Empty when no link is
 * for them, so a card never carries a link that would not list their name.
 */
export function personalLink(doc: Knotwork, guestIds: string[], links: RsvpLink[], keys: ReadonlyMap<string, string>, origin: string): string {
  const all = readGuests(doc);
  const guests = guestIds.map((id) => all[id]).filter((guest) => guest !== undefined);
  if (guests.length === 0 || guests.length !== guestIds.length) return "";
  const settings = readRsvp(doc).links;
  const link = [...links]
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    .find((l) => settings[l.linkId] && guests.every((g) => inScope(g, settings[l.linkId]!.scope)));
  if (!link) return "";
  const households = new Set(guests.map((g) => g.familyId));
  const household = households.size === 1 ? [...households][0] : null;
  const person = guests.length === 1 ? keys.get(keyId(link.linkId, guests[0]!.id)) : undefined;
  return rsvpUrl(link, origin, { ...(household ? { household } : {}), ...(person ? { person } : {}) });
}
