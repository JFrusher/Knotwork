import { Armchair, Banknote, Camera, ClipboardList, Clock, Contact, Footprints, LayoutDashboard, ListChecks, Package, PanelsTopLeft, Smartphone, Users, Utensils, Wine, type LucideIcon } from "lucide-react";

/** What a wedding stores to say it shows a tool. Never renamed: it is data. */
export type ToolId =
  | "seating"
  | "place-cards"
  | "timeline"
  | "delegation"
  | "group-shots"
  | "website"
  | "ceremony"
  | "boxes"
  | "tables"
  | "bar"
  | "money"
  | "checklist"
  | "binder";

/** A way into one part of the wedding, as a tab in the header. */
export interface Tab {
  href: string;
  name: string;
  icon: LucideIcon;
  /**
   * The token class carrying this tab's palette.
   *
   * The tab is where a tool is identified now that the wordmarks have gone, so
   * the active one is underlined in the colour that tool uses throughout. The
   * class rather than a hex value, because the colour is decided once in
   * `lib/design/tokens.css` and this should not hold a second opinion about it.
   */
  tokens: string;
}

/** Something a wedding can add from the toolbox, or remove. */
export interface Tool extends Tab {
  id: ToolId;
  /** Its page. Usually `/<id>`; not always, as the id is data and never renamed while a page can be. */
  href: string;
  tagline: string;
  /** Shown in a wedding that has never chosen. */
  defaultOn: boolean;
  /**
   * Built for a laptop or a tablet on its side: behind `LandscapeGate` below
   * 1024px. True exactly for the routes in `app/(app)/(tools)` — the gate
   * throws on one that is not.
   */
  wide: boolean;
  /** Still behind its switch: listed only for those it is switched on for. */
  preview?: boolean;
  /** Marked New where tools are added. Taken off a release or two after couples get it. */
  isNew?: boolean;
}

/**
 * The guest list: always the first tab, and never removable, because every
 * tool is built on it.
 */
export const GUESTS: Tab = { href: "/guests", name: "Guests", icon: Users, tokens: "seating-tokens" };

/**
 * Every tool, in the order the header draws them: the five in the order the
 * day is planned in, on by default, then those a wedding adds when it wants
 * them.
 */
export const TOOLS: readonly Tool[] = [
  {
    id: "seating",
    href: "/seating",
    tokens: "seating-tokens",
    name: "Seating",
    tagline: "Build the room, then put people in it.",
    icon: Armchair,
    wide: true,
    defaultOn: true,
  },
  {
    id: "place-cards",
    href: "/stationery",
    tokens: "stationery-tokens",
    name: "Stationery",
    tagline: "Place cards, signs and the order of service, from the plan you just made.",
    icon: Contact,
    wide: true,
    defaultOn: true,
  },
  {
    id: "timeline",
    href: "/timeline",
    tokens: "timeline-tokens",
    name: "Timeline",
    tagline: "The run of the day, and what collides.",
    icon: Clock,
    wide: true,
    defaultOn: true,
  },
  {
    id: "delegation",
    href: "/delegation",
    tokens: "delegation-tokens",
    name: "Delegation",
    tagline: "The jobs, and the hands doing them.",
    icon: ClipboardList,
    wide: false,
    defaultOn: true,
  },
  {
    id: "group-shots",
    href: "/group-shots",
    tokens: "group-shots-tokens",
    name: "Group shots",
    tagline: "The family photo list, built from who's who.",
    icon: Camera,
    wide: false,
    defaultOn: true,
  },
  {
    id: "website",
    href: "/website",
    tokens: "stationery-tokens",
    name: "Website",
    tagline: "One private link for your guests: the day, how to get there, and their reply.",
    icon: PanelsTopLeft,
    wide: false,
    defaultOn: false,
  },
  {
    id: "ceremony",
    href: "/ceremony",
    tokens: "group-shots-tokens",
    name: "Ceremony",
    tagline: "Who walks down the aisle, in what order, and to what.",
    icon: Footprints,
    wide: true,
    defaultOn: false,
  },
  {
    id: "boxes",
    href: "/boxes",
    tokens: "delegation-tokens",
    name: "Boxes",
    tagline: "What is packed in which box, and where each has to be, by when.",
    icon: Package,
    wide: false,
    defaultOn: false,
  },
  {
    id: "tables",
    href: "/tables",
    tokens: "seating-tokens",
    name: "Tables",
    tagline: "How each table is laid, for your venue: every place, and what stands in the middle.",
    icon: Utensils,
    wide: false,
    defaultOn: false,
    preview: true,
    isNew: true,
  },
  {
    id: "bar",
    href: "/bar",
    tokens: "delegation-tokens",
    name: "Bar",
    tagline: "How much drink to buy, in bottles and cases, and roughly what it costs.",
    icon: Wine,
    wide: false,
    defaultOn: false,
  },
  {
    id: "money",
    href: "/money",
    tokens: "delegation-tokens",
    name: "Money",
    tagline: "What each supplier costs, what is paid, and what falls due.",
    icon: Banknote,
    wide: false,
    defaultOn: false,
  },
  {
    id: "checklist",
    href: "/checklist",
    tokens: "delegation-tokens",
    name: "Checklist",
    tagline: "What to have done before the day, each with a date.",
    icon: ListChecks,
    wide: false,
    defaultOn: false,
  },
  {
    id: "binder",
    href: "/binder",
    tokens: "timeline-tokens",
    name: "Binder",
    tagline: "The day on your phone, with or without signal.",
    icon: Smartphone,
    wide: false,
    defaultOn: false,
  },
];

/**
 * The wedding's own pages, as against its tools: views over the whole of it,
 * under the wedding's name in the header.
 */
interface WeddingPage {
  href: string;
  name: string;
  icon: LucideIcon;
}

/** Where tools are added and removed; Ctrl/⌘ Shift . goes there from anywhere. */
export const TOOLBOX_HREF = "/settings?tab=tools";

export const WEDDING_PAGES: readonly WeddingPage[] = [{ href: "/", name: "Overview", icon: LayoutDashboard }];
