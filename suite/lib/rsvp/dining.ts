import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { invitedEvents } from "./form";
import { readEvents } from "./settings";

/**
 * The guests who come only to parts of the day with no meal — the evening
 * guests. They need no seat, place card or plate. A guest invited to nothing is
 * not one: an event for some people says nothing about everyone else.
 */
export function eveningOnly(doc: Knotwork): ReadonlySet<string> {
  const events = readEvents(doc);
  const guests = readGuests(doc);
  return new Set(
    Object.values(guests)
      .filter((guest) => {
        const host = !guest.invitedTo?.length && guest.plusOneOf ? guests[guest.plusOneOf] : undefined;
        const invited = invitedEvents(host ?? guest, events);
        return invited.length > 0 && invited.every((event) => !event.meal);
      })
      .map((guest) => guest.id),
  );
}

/** Everyone to give a seat and a plate: coming, and not only for the evening. */
export function dining(doc: Knotwork): Guest[] {
  const evening = eveningOnly(doc);
  return Object.values(readGuests(doc)).filter((guest) => isComing(guest) && !evening.has(guest.id));
}
