import { z } from "zod";
import { daysUntil } from "@/lib/dates";

/** The first telephone number in a record's free-text "how to reach them", as a `tel:` address wants it. */
export function phoneIn(contact: string): string | null {
  const found = contact.match(/\+?\d[\d ()-]{7,}\d/)?.[0].replace(/[^\d+]/g, "");
  return found && found.length >= 9 ? found : null;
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
