import type { Knotwork } from "@jfrusher/knotwork";
import type { Role } from "@/lib/accounts/store";
import { fingerprint } from "@/lib/documents/fingerprint";
import { readSeating, readTimeline, resolvedDay } from "@/lib/model/slices";

/*
 * What the couple are asked to say yes to. Only what they would call a change
 * counts: a note, or a table dragged across the room, leaves their yes standing.
 */
export const SIGNED_OFF = {
  timeline(doc: Knotwork): string {
    const blocks = new Map(readTimeline(doc).blocks.map((block) => [block.id, block]));
    const day = resolvedDay(doc).map(({ id, startMin, contentEndMin }) => [startMin, contentEndMin, blocks.get(id)!.label, blocks.get(id)!.location]);
    return fingerprint(day.map((line) => JSON.stringify(line)).sort());
  },
  seating(doc: Knotwork): string {
    // Where seats are numbered the order is who sits where; elsewhere it means nothing.
    const tables = Object.values(readSeating(doc).tables).map((table) => [table.label, table.seatMode === "seat" ? table.assignedGuestIds : [...table.assignedGuestIds].sort()]);
    return fingerprint(tables.map((table) => JSON.stringify(table)).sort());
  },
};

export type Item = keyof typeof SIGNED_OFF;

/** Whether there is anything to say yes to: a yes to a blank page cannot be taken back. */
export const HAS_PLAN: Record<Item, (doc: Knotwork) => boolean> = {
  timeline: (doc) => resolvedDay(doc).length > 0,
  seating: (doc) => Object.values(readSeating(doc).tables).some((table) => table.assignedGuestIds.some(Boolean)),
};

export const ITEMS: Record<Item, { title: string; href: string }> = {
  timeline: { title: "Running order", href: "/timeline" },
  seating: { title: "Seating plan", href: "/seating" },
};

/** A yes as the server holds it. `approvedBy` is their account's name, null without one or once they have left. */
export interface Signoff {
  item: Item;
  askedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  approvedOf: string | null;
}

export interface Signoffs {
  role: Role;
  planned: boolean;
  signoffs: Signoff[];
}

export type Status = "not asked" | "waiting" | "approved" | "changed";

export function statusOf(signoff: Signoff | undefined, doc: Knotwork): Status {
  if (!signoff) return "not asked";
  if (signoff.approvedOf === SIGNED_OFF[signoff.item](doc)) return "approved";
  // Never answered, or asked again since the last yes.
  return !signoff.approvedAt || Date.parse(signoff.askedAt) > Date.parse(signoff.approvedAt) ? "waiting" : "changed";
}

export async function readSignoffs(weddingId: string): Promise<Signoffs> {
  const response = await fetch(`/api/signoff?wedding=${encodeURIComponent(weddingId)}`);
  if (!response.ok) throw new Error("The couple's sign-off could not be read.");
  return (await response.json()) as Signoffs;
}

/** With `of`, one of the couple says yes to it; without, the planner asks. */
export async function sendSignoff(wedding: string, item: Item, of?: string): Promise<void> {
  const response = await fetch("/api/signoff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wedding, item, of }) });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "That was not saved.");
}
