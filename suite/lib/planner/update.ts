import { longDate } from "@/lib/dates";
import { money } from "./bills";
import type { Client } from "./clients";
import { emailIn } from "./couples";

/** `days` after an ISO date; below zero is before it. */
function shift(iso: string, days: number): string {
  const when = new Date(`${iso}T12:00:00Z`);
  when.setUTCDate(when.getUTCDate() + days);
  return when.toISOString().slice(0, 10);
}

/** This week's news to a couple, ready to read over and send from the planner's own mail. `joined` is who to send to when the record gives no address. */
export function weeklyUpdate({ contact, todos, deposit, balance }: Client["content"], today: string, joined = ""): string {
  const done = todos.filter((t) => t.done && t.doneOn > shift(today, -7));
  const soon = shift(today, 14);
  const next = todos.filter((t) => !t.theirs && !t.done && t.due && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due));
  const owed = ([["Deposit", deposit], ["Balance", balance]] as const).filter(([, fee]) => !fee.paid && fee.amount > 0 && fee.due && fee.due <= soon);
  const list = (title: string, lines: string[]) => (lines.length > 0 ? [`${title}\r\n${lines.map((line) => `- ${line}`).join("\r\n")}`] : []);
  const body = [
    "Hello,",
    "Here is where we are this week.",
    ...list("Done", done.map((t) => t.text)),
    ...list("Coming up", next.map((t) => `${t.text} (by ${longDate(t.due)})`)),
    ...list("To pay", owed.map(([what, fee]) => `${what} of ${money(fee.amount)}, due ${longDate(fee.due)}`)),
    // Theirs are all asked for, dated or not; the planner adds anything else below.
    ["What I need from you:", ...todos.filter((t) => t.theirs && !t.done).map((t) => `- ${t.text}${t.due ? ` (by ${longDate(t.due)})` : ""}`)].join("\r\n"),
  ].join("\r\n\r\n");
  return `mailto:${emailIn(contact) || joined}?subject=${encodeURIComponent("Your wedding this week")}&body=${encodeURIComponent(body)}`;
}

/** After the day: thanks, and the ask for a review. */
export const thankYou = ({ contact }: Client["content"], joined = "") =>
  `mailto:${emailIn(contact) || joined}?subject=${encodeURIComponent("Thank you")}&body=${encodeURIComponent(
    ["Hello,", "Thank you for letting me be part of your wedding. I hope the day was everything you wanted.", "If you were happy with how it went, would you leave me a short review? It helps other couples find me."].join("\r\n\r\n"),
  )}`;
