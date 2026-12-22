import { rotate, type TipState } from "@/lib/tips/tips";
import type { ToolId } from "@/lib/tools";

/**
 * Spotlights: one feature shown at work in a short silent clip, a day at a
 * time, round and round. Only tools the wedding shows, so "Try it" opens
 * something that is there; the tools it has not added are the tips' to offer.
 * The clips are made from the example wedding, so no real names are in them.
 */
export interface Spotlight {
  /** Stored when a couple says "Not interested", so never renamed. */
  id: string;
  /** The tool it belongs to; absent for a feature of the whole app. */
  tool?: ToolId;
  title: string;
  body: string;
  /** Under /spotlight: `<clip>.mp4`, with a still of it at `<clip>.webp`. */
  clip: string;
  /** Where "Try it" goes; absent when the feature is a key press, not a page. */
  href?: string;
}

export const SPOTLIGHTS: readonly Spotlight[] = [
  {
    id: "choose-a-seat",
    tool: "place-cards",
    title: "Name a card by clicking the chair",
    body: "In Stationery, Pick a chair shows the table as a small map. Click one and the card names whoever sits there, even after you move people.",
    clip: "choose-a-seat",
    href: "/stationery",
  },
  {
    id: "guest-link",
    title: "Let guests find their own seat",
    body: "Publish one link and guests type a few letters of their name to see their table, with the room flying to it. It updates itself as seats change. You make it in Settings, under account.",
    clip: "guest-link",
    href: "/settings?tab=account",
  },
  {
    id: "helper-link",
    tool: "delegation",
    title: "Give each helper a page of their own jobs",
    body: "Make a link for anyone on your crew. They see their jobs and the whole day, tick jobs off, and you see who ticked what.",
    clip: "helper-link",
    href: "/delegation",
  },
  {
    id: "supplier-link",
    tool: "delegation",
    title: "Let a supplier confirm their own times",
    body: "A link for each supplier shows when to arrive and what to do. They tap Confirm, and you see that they have, and when.",
    clip: "supplier-link",
    href: "/delegation",
  },
  {
    id: "seat-to-card",
    tool: "place-cards",
    title: "Seat a guest, and their place card is made",
    body: "Stationery draws every place card from the seating plan, so a change of seat never means retyping a name.",
    clip: "seat-to-card",
    href: "/stationery",
  },
  {
    id: "day-follows",
    tool: "timeline",
    title: "Move one moment and the rest of the day follows",
    body: "Drag the ceremony later and everything after it shifts with it. Timeline tells you at once if anything collides.",
    clip: "ceremony-moves",
    href: "/timeline",
  },
  {
    id: "find-anything",
    title: "Find anything in your wedding in a keystroke",
    body: "Press Ctrl+K (⌘K on a Mac), type a guest, a table or a job, and go straight to it, from any page.",
    clip: "find-anything",
  },
  {
    id: "rsvp-link",
    title: "Let guests reply from a link",
    body: "In Guests, Ask guests to reply makes a page where each guest finds their name and says yes, no or can't say yet. You check the answers, or let named guests go straight in. No email needed.",
    clip: "rsvp-link",
    href: "/guests",
  },
  {
    id: "household-invitations",
    tool: "place-cards",
    title: "One invitation for each household",
    body: "In Stationery, the Invitation design makes a card for each family, with a QR code that opens on just their names to reply. Name them all, use the family name, or both.",
    clip: "household-invitations",
    href: "/stationery?piece=invitation-household",
  },
];

/** The spotlight for today, from the tools the wedding shows, and the state to keep. */
export function chooseSpotlight(shown: ReadonlySet<string>, state: TipState, today: string): { spotlight: Spotlight | null; state: TipState } {
  const { item, state: next } = rotate(SPOTLIGHTS, (spotlight) => !spotlight.tool || shown.has(spotlight.tool), state, today);
  return { spotlight: item, state: next };
}
