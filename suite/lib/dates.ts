/** Dates as the suite keeps them: ISO days, `2028-06-01`, in the user's own calendar. */

import { localeOf, type Words } from "@/lib/words/words";

/** Days from `today` to an ISO date: negative once it has passed. */
export function daysUntil(iso: string, today: string): number {
  return Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}

/** Whether a wedding's reply and helper links have stopped: the end of the day after it, as `helper_links_end` works it out in the database (UTC+14). */
export function linksRunOut(weddingDate: string, now = Date.now()): boolean {
  return now >= Date.parse(`${weddingDate}T00:00:00Z`) + 34 * 60 * 60 * 1000;
}

/** Whether a wedding's website has closed: one month after the day, as `site_link_expired` works it out in the database. */
export function siteRunsOut(weddingDate: string, now = Date.now()): boolean {
  const day = new Date(`${weddingDate}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return false;
  const month = day.getUTCMonth();
  day.setUTCMonth(month + 1);
  // 31 January and a month is the last of February, not early March.
  if (day.getUTCMonth() !== (month + 1) % 12) day.setUTCDate(0);
  return linksRunOut(day.toISOString().slice(0, 10), now);
}

/** The date a moment falls on where the user is, as ISO. */
export function localDay(when: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

/** Today's date where the user is, as ISO. */
export function todayIso(): string {
  return localDay(new Date());
}

/**
 * "18 May 2028", or "May 18, 2028" for a US wedding.
 * shortcut: `words` defaults to UK so the many callers that write text for a
 * message or a sheet stay as they were; pass the wedding's words wherever a
 * component can read them.
 */
export function longDate(iso: string, words: Words = "uk"): string {
  const when = new Date(`${iso}T12:00:00`);
  return Number.isNaN(when.getTime())
    ? iso
    : when.toLocaleDateString(localeOf(words), { day: "numeric", month: "long", year: "numeric" });
}

/** "14:05", or "2:05 PM" for a US wedding. */
export const clockTime = (iso: string, words: Words): string =>
  new Date(iso).toLocaleTimeString(localeOf(words), { hour: "numeric", minute: "2-digit" });

/** "18 May, 14:05", or "May 18, 2:05 PM" for a US wedding. */
export const savedStamp = (iso: string, words: Words): string =>
  new Date(iso).toLocaleString(localeOf(words), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Minutes from midnight as a clock reads them: 14:05. */
export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
