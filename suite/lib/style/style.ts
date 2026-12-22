import { z } from "zod";
import type { Knotwork } from "@jfrusher/knotwork";
import { LOOKS, readOurs } from "@/lib/site/site";
import { COLOUR, COLOUR_IDS, COLOURS, LETTERING_IDS, ownPalette, type Palette } from "./kit";

/**
 * "Our style", as the wedding's `style` slice holds it: which colours,
 * lettering and layout the website and the cards share. The parts themselves
 * are in `kit.ts`.
 *
 *   { colours: <id> or { main, second }, lettering: <id>, layout: <id> }
 */
const styleSchema = z.object({
  colours: z.union([z.enum(COLOUR_IDS), z.object({ main: COLOUR, second: COLOUR })]).catch("gold"),
  lettering: z.enum(LETTERING_IDS).catch("flowing"),
  layout: z.enum(LOOKS).catch("classic"),
});

export type Style = z.infer<typeof styleSchema>;

/** The style the website is drawn in, or null where it has a look of its own. Asked for with none saved, it still has its own. */
export const siteStyle = (doc: Pick<Knotwork, "site" | "style">): Style | null => (readOurs(doc.site) ? readStyle(doc.style) : null);

/** Null until the couple save one. A part this build does not know reads as the first of its kind. */
export function readStyle(slice: unknown): Style | null {
  const raw = z.looseObject({}).catch({}).parse(slice);
  return ["colours", "lettering", "layout"].some((part) => raw[part] !== undefined) ? styleSchema.parse(raw) : null;
}

/** The slice with these parts changed. Pass only those: a part this build cannot read would be written back as its default. */
export const withStyle = (slice: unknown, patch: Partial<Style>): Record<string, unknown> => ({ ...z.looseObject({}).catch({}).parse(slice), ...patch });

export const paletteOf = ({ colours }: Style): Palette => (typeof colours === "string" ? COLOURS[colours] : ownPalette(colours.main, colours.second));
