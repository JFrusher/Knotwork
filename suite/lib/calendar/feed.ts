import { z } from "zod";
import { CRLF, escapeText, fold } from "./ics";

export const feedTokenSchema = z.string().regex(/^[0-9a-f]{64}$/);

/** What `planner_calendar_feed` returns. */
// A wedding's date is not checked on the way in, and the database only checks its shape: one that is no day is left out.
export const feedSchema = z
  .array(z.object({ id: z.string(), day: z.string(), text: z.string() }))
  .transform((events) => events.filter((event) => z.iso.date().safeParse(event.day).success));

/** A planner's dates as a calendar to subscribe to: each a whole day. */
export function feedFile(events: z.infer<typeof feedSchema>, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Knotwork//Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Knotwork",
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${escapeText(event.id)}@knotwork`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${event.day.replace(/-/g, "")}`,
      `SUMMARY:${escapeText(event.text)}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ]
    .map(fold)
    .join(CRLF)
    .concat(CRLF);
}
