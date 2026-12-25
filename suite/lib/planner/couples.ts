import { z } from "zod";
import { daysUntil } from "@/lib/dates";

/** The first telephone number in a record's free-text "how to reach them", as a `tel:` address wants it. */
export function phoneIn(contact: string): string | null {
  // Digits inside an email address are not a number, and "+44 (0)" drops its 0.
  const words = contact.replace(/[^\s,;/()<>]+@[^\s,;/()<>]+/g, " ").replace(/(\+\d+ ?)\(0\)/g, "$1");
  // A number starts with + or 0. "12/06", "24/7" and "14:00" are not part of one.
  for (const [run] of words.matchAll(/(?<![\d/:.-])(?:\+\d+|\(?0\d*\)?)(?:[ .-]?\(?(?!\d{1,2}[/:])\d+(?![\da-z])\)?)*/gi)) {
    // Stop at a full number's length, so a second one is not stuck on the end.
    let number = "";
    for (const [group] of run.matchAll(/\+?\d+/g)) {
      if ((number + group).length > (run.startsWith("+") ? 15 : 11)) break;
      number += group;
    }
    if (number.length >= 9) return number;
  }
  // Numbers written without a leading 0, as in North America.
  return words.match(/(?<![\d-])\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?![\d-])/)?.[0].replace(/\D/g, "") ?? null;
}

/** The first whole email address in the same text, ready for a `mailto:`, or "" for the planner to pick. */
export function emailIn(contact: string): string {
  // Split only where an address cannot go on: an apostrophe or a slash may be part of one.
  const found = contact
    .split(/[\s,;:()<>"]+/)
    .map((word) => word.replace(/^['/.]+|['/.]+$/g, ""))
    .find((word) => /^[^@]+@[^@]+\.[a-z]{2,}$/i.test(word));
  return found?.replace(/[?&#%/]/g, encodeURIComponent) ?? "";
}

/** How near a wedding is, for its colour. The words beside it say the same, so colour is never alone. */
export function nearness(date: string, today: string): "near" | "soon" | "far" | null {
  if (!date) return null;
  const days = daysUntil(date, today);
  if (days < 0) return null;
  return days <= 30 ? "near" : days <= 90 ? "soon" : "far";
}

export const NEARNESS = { near: "bg-danger", soon: "bg-gold", far: "bg-ok" } as const;

/** Days from today on which more than one wedding falls, soonest first. */
export function sameDay(entries: Array<{ name: string; date: string }>, today: string): Array<{ date: string; names: string[] }> {
  const days = new Map<string, string[]>();
  for (const { name, date } of entries) {
    if (date >= today) days.set(date, [...(days.get(date) ?? []), name || "A wedding with no names yet"]);
  }
  return [...days]
    .filter(([, names]) => names.length > 1)
    .map(([date, names]) => ({ date, names }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** A planner's saved wording, to start an email or a text with. */
export const messagesSchema = z.object({
  messages: z.array(z.object({ id: z.uuid(), title: z.string().trim().min(1).max(100), text: z.string().max(3000) })).max(30),
});

export type Message = z.infer<typeof messagesSchema>["messages"][number];
