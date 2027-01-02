import { reportError } from "@/lib/sentry/report";
import { importShareKey, unseal } from "@/lib/share/crypto";
import type { CallSheet } from "./callSheet";
import type { KeptSheet } from "./store";

export type Booking = { token: string; key: string; sheet: CallSheet | null; changed: boolean };

export const COULD_NOT_LOAD = "Your bookings could not be loaded. Try again in a moment.";

/** A link as a row: its sheet opened here in the browser, or null if it will not open. */
async function open(link: KeptSheet): Promise<Booking> {
  const changed = link.confirmedAt !== null && Date.parse(link.publishedAt) > Date.parse(link.confirmedAt);
  try {
    const sheet = (await unseal(await importShareKey(link.key), link)) as CallSheet;
    // Sealed by whoever shared it: anything that is not text where text is drawn would take the whole list down.
    if (![sheet?.wedding?.date, sheet?.wedding?.names, sheet?.wedding?.venue, sheet?.supplier].every((part) => typeof part === "string")) throw new Error("not a call sheet");
    return { token: link.token, key: link.key, sheet, changed };
  } catch (cause) {
    reportError(cause, "opening a kept supplier link");
    return { token: link.token, key: link.key, sheet: null, changed };
  }
}

/** The weddings this account has kept, soonest first. Null for nobody signed in. What it throws is fit to show. */
export async function loadBookings(): Promise<Booking[] | null> {
  const response = await fetch("/api/suppliers/kept").catch((cause: unknown) => {
    throw new Error(COULD_NOT_LOAD, { cause });
  });
  if (response.status === 401) return null;
  const body = (await response.json().catch(() => null)) as { links?: KeptSheet[]; error?: string } | null;
  if (!response.ok || !body?.links) throw new Error(body?.error ?? COULD_NOT_LOAD);
  // One at a time: anyone can share a link with any address, and one that does not open must not hide the rest.
  const bookings = await Promise.all(body.links.map((link) => open(link)));
  return bookings.sort((a, b) => (a.sheet?.wedding.date ?? "").localeCompare(b.sheet?.wedding.date ?? ""));
}
