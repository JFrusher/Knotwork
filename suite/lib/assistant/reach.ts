/**
 * Ways out of Knotwork: an email, a text, a WhatsApp, a call or a calendar
 * entry, each already written. Built on this device from the wedding's own
 * contact details, which never go to Charis or the server. Each one opens the
 * person's own app with everything filled in; they press send, so nothing
 * leaves in their name without them.
 */
export type Via = "email" | "text" | "whatsapp" | "call" | "calendar";

export interface Reach {
  via: Via;
  href: string;
  /** For a calendar entry: the file it saves as. */
  file?: string;
}

const enc = encodeURIComponent;

/** Opened by whoever taps it, so no map service hears of anyone who only reads the page. */
export const mapLink = (place: string) => `https://www.google.com/maps/search/?api=1&query=${enc(place)}`;

export const email = (to: string, subject: string, body: string): Reach => ({
  via: "email",
  // Each side of the @ encoded, so a ? or & in an address stays part of it.
  href: `mailto:${to.trim().split("@").map(enc).join("@")}?subject=${enc(subject)}&body=${enc(body)}`,
});

/** A text: to their number when there is one, else the person picks who in their messages app. */
export const text = (phone: string, body: string): Reach => ({
  via: "text",
  // "?&" opens with the words filled in on both iPhone and Android.
  href: `sms:${dialable(phone)}?&body=${enc(body)}`,
});

/**
 * WhatsApp wants the number with its country code. A number written without
 * one ("07700 900123") cannot be turned into one safely, so then the person
 * picks who in WhatsApp.
 */
export const whatsapp = (phone: string, body: string): Reach => {
  const international = dialable(phone).startsWith("+") ? dialable(phone).slice(1) : "";
  return { via: "whatsapp", href: `https://wa.me/${international}?text=${enc(body)}` };
};

export const call = (phone: string): Reach => ({ via: "call", href: `tel:${dialable(phone)}` });

/** A number as a phone dials it: digits, and a leading plus. */
function dialable(phone: string): string {
  const trimmed = phone.trim();
  return (trimmed.startsWith("+") ? "+" : "") + trimmed.replace(/\D/g, "");
}

/** Every way to reach someone with a message, given what is known of them. */
export function message(contact: { email?: string; phone?: string }, subject: string, body: string): Reach[] {
  const ways: Reach[] = [];
  if (contact.email?.trim()) ways.push(email(contact.email, subject, body));
  if (contact.phone?.trim() || !contact.email?.trim()) ways.push(text(contact.phone ?? "", body), whatsapp(contact.phone ?? "", body));
  return ways;
}

export interface CalendarEvent {
  title: string;
  /** YYYY-MM-DD: all day. */
  date: string;
  /** "19:00": at that time, for `minutes`, instead of all day. */
  time?: string;
  minutes?: number;
  /** YYYY-MM-DD: the same time each week until then. */
  weeklyUntil?: string;
  notes?: string;
  location?: string;
}

/** Entries for any calendar app, as one .ics file to open. */
export function calendar(events: CalendarEvent[], file: string): Reach {
  const stamp = `${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Knotwork//Charis//EN", "CALSCALE:GREGORIAN"];
  events.forEach((event, i) => {
    const day = event.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${day}-${i}-${stamp}@knotwork`, `DTSTAMP:${stamp}`);
    if (event.time) {
      const [h, m] = event.time.split(":").map(Number);
      const end = h! * 60 + m! + (event.minutes ?? 30);
      const at = (minutes: number) => `${day}T${pad(Math.floor(minutes / 60) % 24)}${pad(minutes % 60)}00`;
      lines.push(`DTSTART:${at(h! * 60 + m!)}`, `DTEND:${at(end)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${nextDay(event.date)}`);
    }
    // UNTIL takes the same form as the start: a time of day for a timed entry, else a date.
    if (event.weeklyUntil) lines.push(`RRULE:FREQ=WEEKLY;UNTIL=${event.weeklyUntil.replace(/-/g, "")}${event.time ? "T235959" : ""}`);
    lines.push(`SUMMARY:${escape(event.title)}`);
    if (event.location) lines.push(`LOCATION:${escape(event.location)}`);
    if (event.notes) lines.push(`DESCRIPTION:${escape(event.notes)}`);
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return { via: "calendar", href: `data:text/calendar;charset=utf-8,${enc(lines.join("\r\n"))}`, file };
}

const pad = (n: number) => String(n).padStart(2, "0");

function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

/** Text as an .ics value: its commas, semicolons, backslashes and line breaks escaped. */
const escape = (value: string) => value.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
