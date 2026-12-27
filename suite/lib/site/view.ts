import type { Knotwork } from "@jfrusher/knotwork";
import { mapLink } from "@/lib/assistant/reach";
import { formatClock } from "@/lib/minutes";
import { wordsOf, type Words } from "@/lib/words/words";
import { dayPlaces, readCrew, readTimeline } from "@/lib/model/slices";
import type { LetteringId, Palette } from "@/lib/style/kit";
import { paletteOf, siteStyle } from "@/lib/style/style";
import { KINDS, readLook, readSections, webLink, type Look, type SectionId } from "./site";

/** One entry of a section, as guests read it. */
export interface SiteViewItem {
  /** The day only. */
  time: string;
  title: string;
  text: string;
  link: string | null;
}

export interface SiteViewSection {
  id: SectionId;
  heading: string;
  text: string;
  /** A button out of the site: a gift list, or the venue on a map. */
  button: { label: string; href: string } | null;
  items: SiteViewItem[];
  /** Nothing in it yet, so guests are not shown it. The reply form and seat finder are settled by their links (`snapshot.ts`). */
  empty: boolean;
}

export interface SiteView {
  /** The layout, and unless there is a `style`, its colours and lettering too. */
  look: Look;
  /** The couple's own style. The colours themselves, so a page guests already have never needs the kit. */
  style?: { palette: Palette; lettering: LetteringId };
  /** How dates are written, UK or US: a guest's phone has no wedding to ask. */
  words: Words;
  names: string;
  date: string;
  venue: string;
  sections: SiteViewSection[];
}

/**
 * The website as guests would see it, worked out from the wedding.
 *
 * Built field by field: whatever is not named here never reaches the site. Of
 * the day, only what the couple marked for the printed Order of the day, and
 * never a block's notes or who is working on it.
 */
export function siteView(doc: Knotwork): SiteView {
  const venue = doc.event.venueName.trim();
  const sections = readSections(doc.site).filter((section) => section.on);
  const style = siteStyle(doc);
  return {
    look: style?.layout ?? readLook(doc.site),
    ...(style ? { style: { palette: paletteOf(style), lettering: style.lettering } } : {}),
    words: wordsOf(doc.event),
    names: doc.event.coupleNames.trim(),
    date: doc.event.date,
    venue,
    sections: sections.map((section) => {
      const kind = KINDS[section.id];
      const place = [venue, section.address.trim()].filter(Boolean).join(", ");
      const link = kind.link ? webLink(section.link) : null;
      const items: SiteViewItem[] = section.id === "day" ? dayItems(doc, section.layout === "full") : kind.teams ? thanked(doc, section.teams) : [];
      if (kind.items) {
        for (const item of section.items) {
          const shown = { time: "", title: item.title.trim(), text: item.text.trim(), link: kind.items.link ? webLink(item.link) : null };
          if (shown.title || shown.text || shown.link) items.push(shown);
        }
      }
      const button = link ? { label: kind.link!, href: link } : kind.address && place ? { label: "Open in maps", href: mapLink(place) } : null;
      const text = kind.text ? section.text.trim() : "";
      return { id: section.id, heading: section.heading.trim() || kind.heading, text, button, items, empty: section.id !== "reply" && section.id !== "seats" && !text && !button && items.length === 0 };
    }),
  };
}

/** The ticked suppliers: a name and what they did. */
function thanked(doc: Knotwork, ids: string[]): SiteViewItem[] {
  return readCrew(doc)
    .teams.filter((team) => ids.includes(team.id))
    .map((team) => ({ time: "", title: team.name, text: team.tag ? team.tag.charAt(0).toUpperCase() + team.tag.slice(1) : "", link: null }));
}

/** The parts of the day guests are shown. */
export function dayItems(doc: Knotwork, places: boolean): SiteViewItem[] {
  const day = dayPlaces(doc);
  return readTimeline(doc)
    .blocks.filter((block) => block.outputs.includes("order-of-day"))
    .flatMap((block) => day.get(block.id) ?? [])
    .sort((a, b) => a.startMin - b.startMin)
    .map((part) => ({ time: formatClock(part.startMin, { dayOffset: false }), title: part.label, text: places ? part.location : "", link: null }));
}
