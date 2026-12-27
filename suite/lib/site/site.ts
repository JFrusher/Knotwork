import { z } from "zod";
import { newId } from "@/lib/model/ids";

/**
 * The couple's website, as its `site` slice holds it: a look, and the sections
 * in order, each with the couple's own words.
 *
 * The list of sections is closed, and each has fixed fields, so all three looks
 * can draw every one. Facts are not here: names, date, venue and times are read
 * from the tools that own them (`view.ts`), so a changed time changes the site.
 *
 * A section taken off keeps its place and its words, for if it comes back.
 *
 *   { look, ours, photo, order: [section ids], sections: { <id>: { on, heading, text, … } } }
 *
 * `photo` is the cover photo's id; its bytes are kept beside the wedding (`photo.ts`).
 *
 * Only what the couple changed is stored. Defaults are not, or two partners'
 * first edits would clash over sections neither of them touched.
 */
export const LOOKS = ["classic", "modern", "script", "banded", "corners"] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_NAMES: Record<Look, string> = { classic: "Classic", modern: "Modern", script: "Script", banded: "Banded", corners: "Corners" };

export const SECTION_IDS = ["day", "travel", "stay", "know", "gifts", "story", "ask", "note", "reply", "seats", "thanks"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

const words = z.string().catch("");

const itemSchema = z.object({ id: words, title: words, text: words, link: words });

const sectionSchema = z.object({
  /** Empty means the section's usual heading. */
  heading: words,
  text: words,
  link: words,
  address: words,
  /** The day only: each part with its place, or just times and names. */
  layout: z.enum(["full", "times"]).catch("full"),
  /** The seat finder only: open as soon as a guest has the link, or on the wedding day alone. */
  when: z.enum(["always", "day"]).catch("always"),
  /** The reply form only: which RSVP link's form, when there are several. */
  form: words,
  /** Who made our day only: the suppliers the couple ticked, by team id. */
  teams: z.array(z.string()).catch([]),
});

/** `at` is its place in the stored list, which may hold entries this build cannot read. */
export type SectionItem = z.infer<typeof itemSchema> & { at: number };
export type Section = z.infer<typeof sectionSchema> & { id: SectionId; on: boolean; items: SectionItem[] };
type SectionPatch = Partial<Omit<Section, "id" | "items">>;

interface Kind {
  heading: string;
  /** Where what it shows comes from, told to the couple while they edit it. */
  source: string;
  text?: boolean;
  /** One link out, and what its button says. */
  link?: string;
  address?: boolean;
  layout?: boolean;
  when?: boolean;
  teams?: boolean;
  items?: { max: number; title: string; text: string; link?: boolean };
  /** Until the couple add it or take it off. */
  startsOn: boolean;
}

export const KINDS: Record<SectionId, Kind> = {
  day: { heading: "The day", source: "From Timeline: the parts marked for its Order of the day. Change what is shown, and when, there.", layout: true, startsOn: true },
  travel: { heading: "Getting there", source: "The venue comes from your wedding details.", address: true, items: { max: 6, title: "By car", text: "Where to park" }, startsOn: true },
  stay: { heading: "Places to stay", source: "Your own words.", items: { max: 6, title: "Name of the place", text: "How far it is, and when to book", link: true }, startsOn: false },
  know: { heading: "Good to know", source: "Your own words.", items: { max: 12, title: "What to wear", text: "What guests should know" }, startsOn: true },
  gifts: { heading: "Gifts", source: "Your own words, and one link.", text: true, link: "See our gift list", startsOn: true },
  story: { heading: "Our story", source: "Your own words.", text: true, startsOn: false },
  ask: { heading: "Who to ask", source: "Your own words. Guests will see any number or email you put here.", items: { max: 4, title: "Name", text: "How to reach them" }, startsOn: false },
  note: { heading: "A note from us", source: "Your own words.", text: true, startsOn: false },
  reply: { heading: "Will you be there?", source: "Your reply form. It can move, but it always stays on the site.", startsOn: true },
  seats: { heading: "Find your seat", source: "Your seat link: each guest’s name and table. Set it up in Settings.", when: true, startsOn: false },
  thanks: { heading: "Who made our day", source: "The suppliers you tick, by name. Guests never see their phone number or email.", teams: true, startsOn: false },
};

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const recordOf = (v: unknown): Raw => (isRecord(v) ? v : {});
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const storedSection = (slice: unknown, id: SectionId): Raw => recordOf(recordOf(recordOf(slice)["sections"])[id]);

/** Every section's place, with any a newer version put there. One the couple's order does not name follows the rest. */
const orderOf = (slice: unknown): unknown[] => [...new Set([...listOf(recordOf(slice)["order"]), ...SECTION_IDS])];

const isSectionId = (id: unknown): id is SectionId => (SECTION_IDS as readonly unknown[]).includes(id);

export const readLook = (slice: unknown): Look => z.enum(LOOKS).catch("classic").parse(recordOf(slice)["look"]);

/** Whether the site is drawn in the couple's own style (`lib/style`). Its look is kept underneath, to go back to. */
export const readOurs = (slice: unknown): boolean => recordOf(slice)["ours"] === true;

export const withOurs = (slice: unknown): Raw => ({ ...recordOf(slice), ours: true });

/** The cover photo's id, or null for none. */
export const readPhoto = (slice: unknown): string | null => {
  const id = recordOf(slice)["photo"];
  return typeof id === "string" && id !== "" ? id : null;
};

/** Null takes it off, and is stored, so a partner's older copy does not bring it back. */
export const withPhoto = (slice: unknown, photo: string | null): Raw => ({ ...recordOf(slice), photo });

function readSection(slice: unknown, id: SectionId): Section {
  const raw = storedSection(slice, id);
  return {
    ...sectionSchema.parse(raw),
    id,
    on: id === "reply" || z.boolean().catch(KINDS[id].startsOn).parse(raw["on"]),
    items: listOf(raw["items"]).flatMap((item, at) => (isRecord(item) ? [{ ...itemSchema.parse(item), at }] : [])),
  };
}

/** Every section there is, on or off, in the couple's order. */
export const readSections = (slice: unknown): Section[] => orderOf(slice).filter(isSectionId).map((id) => readSection(slice, id));

/** Whether the couple typed anything into a section. */
export const written = (section: Section): boolean =>
  [section.heading, section.text, section.link, section.address, ...section.items.flatMap((item) => [item.title, item.text, item.link])].some((typed) => typed.trim() !== "");

/** Choices the couple made that are not words: a design, a photo, an order, a section added, taken off or shown another way. */
export const siteChoices = (slice: unknown): number => {
  const { look, ours, order, sections } = recordOf(slice);
  return [look, ours, order, readPhoto(slice) ?? undefined, ...Object.values(recordOf(sections)).flatMap((section) => [recordOf(section)["on"], recordOf(section)["layout"], recordOf(section)["when"]])].filter((choice) => choice !== undefined).length;
};

/** A look of the site's own. False is stored, so a partner's older copy does not bring "Our style" back. */
export const withLook = (slice: unknown, look: Look): Raw => ({ ...recordOf(slice), look, ...(readOurs(slice) ? { ours: false } : {}) });

/** The slice with one section's stored fields changed, and everything else in it as it was. */
const withSection = (slice: unknown, id: SectionId, patch: Raw): Raw => ({
  ...recordOf(slice),
  sections: { ...recordOf(recordOf(slice)["sections"]), [id]: { ...storedSection(slice, id), ...patch } },
});

export const patchSection = (slice: unknown, id: SectionId, patch: SectionPatch): Raw => withSection(slice, id, patch);

const withItems = (slice: unknown, id: SectionId, change: (items: unknown[]) => unknown[]): Raw =>
  withSection(slice, id, { items: change(listOf(storedSection(slice, id)["items"])) });

export const addItem = (slice: unknown, id: SectionId): Raw => withItems(slice, id, (items) => [...items, { id: newId("entry") }]);

export const patchItem = (slice: unknown, id: SectionId, at: number, patch: Partial<Omit<SectionItem, "id" | "at">>): Raw =>
  withItems(slice, id, (items) => items.map((item, index) => (index === at ? { ...recordOf(item), ...patch } : item)));

export const dropItem = (slice: unknown, id: SectionId, at: number): Raw => withItems(slice, id, (items) => items.filter((_, index) => index !== at));

/** One place up or down among the sections that are showing. At the end already, it stays. */
export function moveSection(slice: unknown, id: SectionId, by: -1 | 1): Raw {
  const order = orderOf(slice);
  const from = order.indexOf(id);
  const showing = (other: unknown) => isSectionId(other) && readSection(slice, other).on;
  let to = from + by;
  while (to >= 0 && to < order.length && !showing(order[to])) to += by;
  if (to < 0 || to >= order.length) return recordOf(slice);
  const rest = order.filter((other) => other !== id);
  return { ...recordOf(slice), order: [...rest.slice(0, to), id, ...rest.slice(to)] };
}

/** A section straight after another, or first when `after` is null. */
export function placeSection(slice: unknown, id: SectionId, after: SectionId | null): Raw {
  const rest = orderOf(slice).filter((other) => other !== id);
  const at = after === null ? 0 : rest.indexOf(after) + 1;
  return { ...recordOf(slice), order: [...rest.slice(0, at), id, ...rest.slice(at)] };
}

/** A typed web address as one safe to put on a page, or null when it is not one. */
export function webLink(typed: string): string | null {
  const text = typed.trim();
  // A number after the colon is a port, not the rest of a scheme.
  const address = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  // An email address reads as a username at a host.
  if (url.username || url.password) return null;
  return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
}
