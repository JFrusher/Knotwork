import type { Knotwork } from "@jfrusher/knotwork";
import { ceremonyPlace } from "@/lib/ceremony/checks";
import { longDate } from "@/lib/dates";
import { formatClock } from "@/lib/minutes";
import { coupleTitle } from "@/lib/model/partners";
import { dayPlaces, readCeremony } from "@/lib/model/slices";
import type { GuestRow } from "../core/data/rows";

// Apart from fromCeremony so the room's rows can print them without pulling in the typesetter (fontkit breaks server prerender).
/** The columns a booklet's pages can print, besides the page's own: `{{Couple}}` on the cover. */
export const BOOKLET_COLUMNS = ["Couple", "Date", "Venue", "Time", "Officiant"] as const;

/** The wedding's facts a booklet prints, as one row. Empty where not known yet. */
export function bookletFacts(doc: Knotwork): GuestRow {
  const ceremony = readCeremony(doc);
  const { place } = ceremonyPlace(ceremony, dayPlaces(doc));
  return {
    Couple: coupleTitle(doc.event.partners) || doc.event.coupleNames,
    Date: doc.event.date ? longDate(doc.event.date) : "",
    Venue: place?.location || doc.event.venueName,
    Time: place ? formatClock(place.startMin) : "",
    Officiant: ceremony.officiant,
  };
}
