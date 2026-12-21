import { summarise } from "@/lib/model/content";
import { daysUntil } from "@/lib/dates";
import type { ToolId } from "@/lib/tools";

/**
 * Tips: a tool a wedding has not added, said once when its own work would
 * start to help. Fixed text, chosen by what is in the wedding, never by a
 * model, so nothing is sent anywhere and nothing runs out.
 */

type Summary = ReturnType<typeof summarise>;

export interface Tip {
  /** Stored when a couple says "Not for me", so never renamed. */
  id: string;
  tool: ToolId;
  title: string;
  body: string;
  /** Whether the wedding is at the point this would help. */
  when: (wedding: Summary, today: string) => boolean;
}

const BOXES_DAYS = 60;

/** In the order they are offered. */
export const TIPS: readonly Tip[] = [
  {
    id: "stationery",
    tool: "place-cards",
    title: "Place cards from the seating plan",
    body: "You have a seating plan. Stationery makes place cards, signs and the order of service from it.",
    when: (w) => w.tables > 0 && w.guests >= 10,
  },
  {
    id: "ceremony",
    tool: "ceremony",
    title: "Plan the walk down the aisle",
    body: "The day has a shape now. Ceremony keeps who walks, in what order and to what song.",
    when: (w) => w.blocks >= 1,
  },
  {
    id: "checklist",
    tool: "checklist",
    title: "A dated checklist for the weeks before",
    body: "With a guest list in place, Checklist gives each job a date so nothing is left to the last week.",
    when: (w) => w.guests >= 10,
  },
  {
    id: "bar",
    tool: "bar",
    title: "How much drink to buy",
    body: "Bar turns your guest count into bottles and cases, and a rough cost.",
    when: (w) => w.guests >= 20,
  },
  {
    id: "money",
    tool: "money",
    title: "Keep track of what is paid and what is due",
    body: "Money lists what each supplier costs and when it falls due.",
    when: (w) => w.crew >= 1 || w.jobs >= 1,
  },
  {
    id: "boxes",
    tool: "boxes",
    title: "Pack the boxes once, and know where each goes",
    body: "Boxes says what is in each one, where it has to be and by when.",
    when: (w, today) => w.date !== "" && daysUntil(w.date, today) >= 0 && daysUntil(w.date, today) <= BOXES_DAYS,
  },
  {
    id: "binder",
    tool: "binder",
    title: "The day on your phone",
    body: "Binder shows what is on now and next, with or without signal.",
    when: (w) => w.blocks >= 3,
  },
];

/** What a wedding has been told, kept in this browser. */
export interface TipState {
  muted: string[];
  /** Offered so far in this round, so a round shows each tip before any repeats. */
  seen: string[];
  /** The tip offered today, so it stays for the day and the next waits for tomorrow. */
  today: { id: string; on: string } | null;
}

export const NO_TIPS_YET: TipState = { muted: [], seen: [], today: null };

export function readTipState(text: string | null): TipState {
  if (text === null) return NO_TIPS_YET;
  try {
    const saved = JSON.parse(text) as Partial<TipState>;
    const ids = (list: unknown) => (Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : []);
    return { muted: ids(saved.muted), seen: ids(saved.seen), today: saved.today && typeof saved.today.id === "string" && typeof saved.today.on === "string" ? saved.today : null };
  } catch {
    // shortcut: unreadable text starts the tips again; there is nothing in it worth a crash.
    return NO_TIPS_YET;
  }
}

/**
 * The tip to show, and the state to keep. Null tip: nothing to say today.
 * `hidden` is the tools the wedding does not show.
 */
export function chooseTip(wedding: Summary, hidden: ReadonlySet<string>, state: TipState, today: string): { tip: Tip | null; state: TipState } {
  const fits = (tip: Tip) => hidden.has(tip.tool) && !state.muted.includes(tip.id) && tip.when(wedding, today);
  if (state.today?.on === today) return { tip: TIPS.find((tip) => tip.id === state.today!.id && fits(tip)) ?? null, state };
  const open = TIPS.filter(fits);
  const fresh = open.filter((tip) => !state.seen.includes(tip.id));
  const [tip] = fresh.length > 0 ? fresh : open;
  if (!tip) return { tip: null, state };
  const seen = fresh.length > 0 ? [...state.seen, tip.id] : [tip.id];
  return { tip, state: { ...state, seen, today: { id: tip.id, on: today } } };
}
