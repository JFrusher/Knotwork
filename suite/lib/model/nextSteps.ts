import type { Knotwork } from "@jfrusher/knotwork";
import { todayIso } from "@/lib/dates";
import { fortnight } from "./fortnight";
import { readiness, type Readiness } from "./readiness";

const rank = (item: Readiness) => (item.severity === "blocking" ? 0 : 1);

/** What is left, the one to do first at the front: `all` of it, and `items`, the front page's share. */
export function nextSteps(doc: Knotwork, raw: unknown, today: string = todayIso()): { items: Readiness[]; all: Readiness[] } {
  // The fortnight card already lists what would print wrong: said once, not twice.
  const listed = fortnight(doc, raw, today)?.open ?? [];
  // Blocking first; `sort` is stable, so each keeps What is left's order.
  const all = readiness(doc, raw, today).sort((a, b) => rank(a) - rank(b));
  return { items: all.filter((item) => !listed.some((other) => other.id === item.id)), all };
}
