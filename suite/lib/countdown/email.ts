import { migrate } from "@jfrusher/knotwork";
import { daysUntil } from "@/lib/dates";
import { readiness } from "@/lib/model/readiness";

/** Days to go at which an email is due. Each goes once, to someone opted in. */
export const MILESTONES = [90, 60, 30, 14, 7] as const;

/** The step due today, or null: not yet at 90 days, past the day, or this step already sent. */
export function dueMilestone(days: number, last: number | null): number | null {
  if (days < 0) return null;
  // MILESTONES descends, so the last one still >= days is the nearest.
  const step = MILESTONES.filter((m) => m >= days).at(-1);
  if (step === undefined) return null;
  return last === null || step < last ? step : null;
}

/** What progress is kept for: this wedding on this date. A new date or wedding starts the steps again. */
export function countdownScope(weddingId: string, document: unknown): string {
  return `${weddingId}:${migrate((document ?? {}) as Record<string, unknown>).event.date}`;
}

export interface CountdownEmail {
  milestone: number;
  subject: string;
  text: string;
  html: string;
}

/**
 * What the front page's What is left says, as an email. Counts and the fixed
 * names of the next steps only: nothing the couple typed (no names, no notes)
 * goes to the sender. Null when there is no date or nothing is due.
 */
export function countdownEmail(document: unknown, today: string, last: number | null, origin: string, unsubscribeUrl: string): CountdownEmail | null {
  const raw = (document ?? {}) as Record<string, unknown>;
  const doc = migrate(raw);
  if (!doc.event.date) return null;
  const days = daysUntil(doc.event.date, today);
  const milestone = dueMilestone(days, last);
  if (milestone === null) return null;

  const items = readiness(doc, raw, today);
  const next = [...items.filter((i) => i.severity === "blocking"), ...items.filter((i) => i.severity !== "blocking")].slice(0, 3);
  const to = `${days} ${days === 1 ? "day" : "days"} to go`;
  const left = items.length === 0 ? "nothing left on your list" : `${items.length} ${items.length === 1 ? "thing" : "things"} left`;
  const subject = `${to}, ${left}`;
  const open = `${origin}/`;

  const text = [
    `${to}: ${left}.`,
    ...(next.length ? ["", "Next:", ...next.map((i) => `- ${i.action}: ${origin}${i.href}`)] : []),
    "",
    `Open your wedding: ${open}`,
    "",
    `You get this because you turned on countdown emails in Knotwork. Stop them in one click: ${unsubscribeUrl}`,
  ].join("\n");

  const html = [
    `<p><strong>${to}: ${left}.</strong></p>`,
    ...(next.length ? ["<p>Next:</p><ul>", ...next.map((i) => `<li><a href="${origin}${i.href}">${i.action}</a></li>`), "</ul>"] : []),
    `<p><a href="${open}">Open your wedding</a></p>`,
    `<p style="color:#666;font-size:12px">You get this because you turned on countdown emails in Knotwork. <a href="${unsubscribeUrl}">Stop them in one click</a>.</p>`,
  ].join("");

  return { milestone, subject, text, html };
}
