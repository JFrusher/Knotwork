import type { Knotwork } from "@jfrusher/knotwork";
import { z } from "zod";
import { readRsvp } from "@/lib/rsvp/settings";
import type { RsvpLink } from "@/lib/rsvp/store";
import type { GuestLinkRecord } from "@/lib/share/store";
import { COLOUR, LETTERING_IDS } from "@/lib/style/kit";
import { LOOKS, SECTION_IDS, readSections } from "./site";
import { siteView } from "./view";

/** A web address, and nothing a click could run. */
const href = z.string().regex(/^https?:\/\//);

const sectionSchema = z.object({
  id: z.enum(SECTION_IDS),
  heading: z.string(),
  text: z.string(),
  button: z.object({ label: z.string(), href }).nullable(),
  items: z.array(z.object({ time: z.string(), title: z.string(), text: z.string(), link: href.nullable() })),
  empty: z.boolean(),
});

/** A guest's tab may be older than the couple's: a section it cannot draw is left out, not a page that fails to open. */
const knownSections = (sections: unknown) =>
  Array.isArray(sections) ? sections.filter((section) => !(typeof section?.id === "string" && !(SECTION_IDS as readonly string[]).includes(section.id))) : sections;

/**
 * What a website's link opens: the page as guests read it, sealed under the
 * link's key. The guest's browser parses what it opens; a sealed value is
 * still input, and an old tab may hold an older shape.
 */
export const siteSchema = z.object({
  v: z.literal(1),
  look: z.enum(LOOKS),
  /** Absent on a site in a look of its own, and on every one published before there was a style. */
  style: z.object({ palette: z.object({ ground: COLOUR, panel: COLOUR, text: COLOUR, quiet: COLOUR, accent: COLOUR, line: COLOUR }), lettering: z.enum(LETTERING_IDS) }).optional(),
  words: z.enum(["uk", "us"]),
  names: z.string(),
  date: z.string(),
  venue: z.string(),
  sections: z.preprocess(knownSections, z.array(sectionSchema)),
  /** The RSVP link whose form is drawn in the page, or null for no form. */
  reply: z.object({ token: z.string().regex(/^[0-9a-f]{32}$/), key: z.string() }).nullable(),
  /** The seat link searched in the page. Absent on every site published before it could be. */
  seats: z.object({ token: z.string().regex(/^[0-9a-f]{32}$/), key: z.string(), onDay: z.boolean().optional() }).nullable().optional(),
});
export type SiteSnapshot = z.infer<typeof siteSchema>;

/** The RSVP link behind the site's form: the couple's choice while it is live, else the widest, oldest one. */
export function replyLink(doc: Knotwork, links: RsvpLink[]): RsvpLink | null {
  const chosen = readSections(doc.site).find((section) => section.id === "reply")!.form;
  const settings = readRsvp(doc).links;
  const everyone = (link: RsvpLink) => (settings[link.linkId]?.scope.kind === "all" ? 0 : 1);
  return links.find((link) => link.linkId === chosen) ?? [...links].sort((a, b) => everyone(a) - everyone(b) || a.publishedAt.localeCompare(b.publishedAt))[0] ?? null;
}

/** `siteView` names every field that may leave the wedding; here the sections with nothing for a guest go too. */
export function siteSnapshot(doc: Knotwork, reply: RsvpLink | null, seats: GuestLinkRecord | null): SiteSnapshot {
  const view = siteView(doc);
  // Taken off, its key goes too: a hidden section must not leave guests' names openable from the page.
  const finder = view.sections.some((section) => section.id === "seats") ? seats : null;
  const onDay = readSections(doc.site).find((section) => section.id === "seats")!.when === "day";
  return {
    v: 1,
    ...view,
    sections: view.sections.filter((section) => (section.id === "reply" ? reply !== null : section.id === "seats" ? finder !== null : !section.empty)),
    reply: reply ? { token: reply.token, key: reply.key } : null,
    seats: finder ? { token: finder.token, key: finder.key, ...(onDay ? { onDay } : {}) } : null,
  };
}
