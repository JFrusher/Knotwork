import type { Knotwork } from "@jfrusher/knotwork";
import { guestName, readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { guestsByKey } from "./apply";
import { inScope, responseKey } from "./form";
import type { RsvpLinkSettings } from "./settings";
import { readSecret } from "./settings";

/** One reminder to send: a household's waiting members together, or one guest on their own. */
export interface Waiting {
  household: string | null;
  /** The answer key of a guest on their own, for their personal link. */
  person: string | null;
  guests: Guest[];
}

/**
 * Who a link is for and has not been heard from. A reply still waiting to be
 * added to the list (`unapplied`, by answer key) counts as heard: nobody is
 * chased for something they have sent.
 */
export async function stillToReply(doc: Knotwork, scope: RsvpLinkSettings["scope"], unapplied: string[]): Promise<Waiting[]> {
  const byKey = await guestsByKey(doc);
  const heard = new Set(unapplied.map((key) => byKey.get(key)?.id));
  const waiting = Object.values(readGuests(doc))
    .filter((g) => inScope(g, scope) && guestName(g) && g.rsvpStatus === "pending" && !g.rsvpAt && !heard.has(g.id))
    .sort((a, b) => guestName(a).localeCompare(guestName(b)));
  const rows = new Map<string, Waiting>();
  const secret = readSecret(doc);
  for (const guest of waiting) {
    const household = guest.familyId ?? null;
    const row = rows.get(household ?? guest.id);
    if (row) row.guests.push(guest);
    else rows.set(household ?? guest.id, { household, person: household || !secret ? null : await responseKey(secret, guest.id), guests: [guest] });
  }
  return [...rows.values()];
}
