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

/** Whether a link can still be used to ask somebody by name. */
export function takesReplies(settings: RsvpLinkSettings): boolean {
  // Nobody to remind through a link with no list (an answer cannot be matched to a guest), or one that has stopped taking replies.
  return settings.mode !== "open" && !(settings.closesAt !== null && Date.parse(settings.closesAt) < Date.now() && !settings.acceptsLate);
}

/** Guests by household, in the order given; anyone without one is on their own. */
export function households(guests: Guest[]): Guest[][] {
  const rows = new Map<string, Guest[]>();
  for (const guest of guests) {
    const key = guest.familyId ?? guest.id;
    rows.set(key, [...(rows.get(key) ?? []), guest]);
  }
  return [...rows.values()];
}

/** Named guests not yet heard from. `heard` is whose reply is waiting to be added to the list. */
export function waitingGuests(guests: Guest[], heard: ReadonlySet<string>): Guest[] {
  return guests.filter((g) => guestName(g) && g.rsvpStatus === "pending" && !g.rsvpAt && !heard.has(g.id));
}

/** The reminder pasted to one household, with its link. */
export function reminder(members: Guest[], url: string): string {
  const hello = new Intl.ListFormat("en-GB").format(members.map((g) => g.firstName || guestName(g)));
  return `Hi ${hello}, we haven’t had your reply yet. Please let us know if you can make it: ${url}`;
}

/**
 * Who a link is for and has not been heard from. A reply still waiting to be
 * added to the list (`unapplied`, by answer key) counts as heard: nobody is
 * chased for something they have sent.
 */
export async function stillToReply(doc: Knotwork, scope: RsvpLinkSettings["scope"], unapplied: string[]): Promise<Waiting[]> {
  const byKey = await guestsByKey(doc);
  const heard = new Set(unapplied.flatMap((key) => byKey.get(key)?.id ?? []));
  const waiting = waitingGuests(Object.values(readGuests(doc)), heard)
    .filter((g) => inScope(g, scope))
    .sort((a, b) => guestName(a).localeCompare(guestName(b)));
  const secret = readSecret(doc);
  return Promise.all(
    households(waiting).map(async (members): Promise<Waiting> => {
      const household = members[0]!.familyId ?? null;
      return { household, person: household || !secret ? null : await responseKey(secret, members[0]!.id), guests: members };
    }),
  );
}
