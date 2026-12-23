import type { Knotwork } from "@jfrusher/knotwork";
import { z } from "zod";
import { LOOK_NAMES, LOOKS, type Look } from "@/lib/site/site";
import { COLOUR_IDS, COLOURS, LETTERING, LETTERING_IDS, type ColourId, type LetteringId } from "@/lib/style/kit";
import { readStyle, type Style } from "@/lib/style/style";
import { contactDetails } from "./guard";
import type { Schema } from "./provider";
import { madeUp, packed } from "./site";

/**
 * Charis on "Our style": what she is told of it, the styles she may offer, and
 * the checks on them.
 *
 * She writes nothing. An offer is a style to try on in Stationery's Designs
 * window, made only of the kit's parts, and the couple keep it there or not.
 */

/** Their own two colours. She is told only that they have them: some colour codes look like a postcode. */
const OWN = "own";
const COLOUR_CHOICES = [...COLOUR_IDS, OWN] as const;

const partsSchema = z.object({ colours: z.enum(COLOUR_CHOICES), lettering: z.enum(LETTERING_IDS), layout: z.enum(LOOKS) });
export type Parts = z.infer<typeof partsSchema>;

export const styleSentSchema = z.object({
  /** The style they have, or are trying on; null with none. */
  now: partsSchema.nullable(),
  /** Whether this person lets her offer others, in Settings. */
  mayChange: z.boolean(),
});
export type StyleSent = z.infer<typeof styleSentSchema>;

export function styleSent(doc: Pick<Knotwork, "style">): StyleSent {
  const style = readStyle(doc.style);
  return { now: style && { ...style, colours: typeof style.colours === "string" ? style.colours : OWN }, mayChange: true };
}

// ── The kit, in words ────────────────────────────────────────────────────────

const COLOURS_SAY: Record<ColourId, string> = {
  gold: "warm ivory, deep brown, antique gold: classic, formal, candlelit",
  sage: "white and soft grey-green: natural, garden, relaxed",
  blush: "pale pink and rose brown: romantic, soft",
  navy: "crisp white, navy, silver: smart, black tie, coastal",
  terracotta: "cream, burnt orange, earth: sunny, rustic, autumn",
  burgundy: "deep wine red on cream: rich, autumn and winter, evening",
  "dusty-blue": "pale grey-blue: calm, airy, spring or by the sea",
  mono: "black on white: modern, city, formal",
  forest: "deep green and old gold: woodland, winter, rich",
  lavender: "soft purple: gentle, spring and summer, evening",
  coral: "warm coral pink: bright, summery, cheerful",
  copper: "charcoal with copper: industrial, city, autumn",
};
const LETTERING_SAY: Record<LetteringId, string> = {
  flowing: "grand looped calligraphy: the most formal and romantic",
  handwritten: "light, friendly script: soft and relaxed",
  clean: "plain Roman capitals and simple text: modern, uncluttered",
  bookish: "warm bookish serif: quiet, literary, easy to read",
  elegant: "thin, tall serif: light, refined, softer than bold",
  bold: "strong high-contrast serif: confident, dramatic, formal",
  airy: "looped calligraphy names over plain modern text: romantic but easy to read",
  timeless: "Roman capitals over a bookish serif: traditional, calm",
  storybook: "high-contrast serif names over a bookish serif: warm, old-fashioned",
};
const LAYOUT_SAY: Record<Look, string> = {
  classic: "centred inside a fine double border: traditional",
  modern: "to the left beside a band of colour: fresh, simple",
  script: "large names under a fine arch: romantic",
  banded: "centred between a band of colour at the top and a fine one at the foot: cheerful, bold",
  corners: "centred, with a fine mark at each corner: understated, elegant",
};
const listed = (all: Record<string, string>) => Object.entries(all).map(([id, says]) => `${id} (${says})`).join("; ");

/** The parts she may choose from, for her instructions. */
export const KIT_GUIDE = [`\`colours\`: ${listed(COLOURS_SAY)}.`, `\`lettering\`: ${listed(LETTERING_SAY)}.`, `\`layout\`: ${listed(LAYOUT_SAY)}.`];

// ── What she may draft ───────────────────────────────────────────────────────

const offerSchema = partsSchema.extend({ why: z.string() });
type Offer = z.infer<typeof offerSchema>;

export interface StyleDraft {
  say: string;
  styles: Offer[];
}

export const STYLES: Schema = {
  name: "styles",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "styles"],
    properties: {
      say: { type: "string" },
      styles: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["colours", "lettering", "layout", "why"],
          properties: {
            colours: { type: "string", enum: [...COLOUR_CHOICES] },
            lettering: { type: "string", enum: [...LETTERING_IDS] },
            layout: { type: "string", enum: [...LOOKS] },
            why: { type: "string" },
          },
        },
      },
    },
  },
};

// ── The checks ───────────────────────────────────────────────────────────────

const MAX_STYLES = 3;
const MAX_WHY = 160;

export interface StyleFacts {
  style: StyleSent;
  couple: string[];
  date: string;
  /** Every word a fact may come from: what the couple wrote, and the venue. */
  said: string[];
}

const TITLES = [...Object.values(COLOURS), ...Object.values(LETTERING)].map(({ title }) => title).concat(Object.values(LOOK_NAMES));
const keyOf = ({ colours, lettering, layout }: Parts) => `${colours} ${lettering} ${layout}`;

/** What is wrong with each style, by its place in the list, and with the list as a whole, under -1. None at all is fine: then she only talks. */
export function styleProblems(draft: StyleDraft, facts: StyleFacts): Map<number, string> {
  const problems = new Map<number, string>();
  if (draft.styles.length > MAX_STYLES) problems.set(-1, `There are ${draft.styles.length} styles: give at most ${MAX_STYLES}.`);
  const seen = new Set(facts.style.now ? [keyOf(facts.style.now)] : []);
  draft.styles.forEach((offer, i) => {
    const why = problemWith(offer, facts, seen);
    if (why) problems.set(i, `Style ${i + 1}: ${why}`);
    else seen.add(keyOf(offer));
  });
  return problems;
}

function problemWith(offer: Offer, facts: StyleFacts, seen: ReadonlySet<string>): string | null {
  // Not every provider keeps to the schema it is given.
  if (!offerSchema.safeParse(offer).success) return "it does not fit the shape asked for.";
  if (offer.colours === OWN && facts.style.now?.colours !== OWN) return 'they have not put in colours of their own, so `colours` cannot be "own".';
  if (seen.has(keyOf(offer))) return "it is the same as the one they have, or as another here.";
  if (!offer.why.trim()) return "`why` is empty.";
  if (offer.why.length > MAX_WHY) return `\`why\` is ${offer.why.length} characters: at most ${MAX_WHY}.`;
  const contact = contactDetails(offer.why);
  if (contact) return `\`why\` has ${contact} in it: take it out.`;
  const unknown = madeUp(offer.why, { ...facts, said: [...facts.said, ...TITLES] });
  return unknown ? `\`why\` says "${unknown}", which is not in the wedding or in what they wrote: take it out.` : null;
}

// ── Her answer, and back ─────────────────────────────────────────────────────

/** Her words with no tags of their own, then the styles that check out, as the app's own tag. */
export function styleReply(draft: StyleDraft, facts: StyleFacts): string {
  const problems = styleProblems(draft, facts);
  const good = draft.styles.filter((_, i) => !problems.has(i)).slice(0, MAX_STYLES);
  const say = draft.say.replace(/\[\[|\]\]/g, " ").trim();
  // Her words were written about styles that did not check out.
  if (good.length === 0 && draft.styles.length > 0) return "I couldn't find one that fits and isn't what you have. What would you like to change: the colours, the lettering or the layout?";
  if (good.length === 0) return say || "What feel are you after, and are any colours fixed already?";
  return `${say || "Here is what I would try."}\n[[style:${good.map((offer) => packed({ ...offer, why: offer.why.trim().replace(/\s+/g, " ") })).join("|")}]]`;
}

// Only what `styleReply` writes: her other tags carry the couple's words, which may look like the start of one.
const offersFrom = (text: string): Offer[] => (/\[\[style:(\{"[^\]]*\})\]\]/.exec(text)?.[1]?.split("|") ?? []).map((one) => offerSchema.parse(JSON.parse(one)));

export interface StyleOffer {
  style: Style;
  title: string;
  why: string;
}

/** The styles in an answer, ready to try on. `own` is the couple's two colours as they were when she was asked. */
export const stylesIn = (text: string, own: Style["colours"] | undefined, reveal: (text: string) => string): StyleOffer[] =>
  offersFrom(text).map(({ colours, lettering, layout, why }) => ({
    style: { colours: colours === OWN ? own! : colours, lettering, layout },
    title: `${colours === OWN ? "Your own colours" : COLOURS[colours].title}, ${LETTERING[lettering].title.toLowerCase()} lettering, ${LOOK_NAMES[layout]} layout`,
    why: reveal(why),
  }));

/** What she offered, in words, for "the second, but softer": her cards are the app's. */
export const stylesTold = (tag: string): string => offersFrom(tag).map(keyOf).join("; ");
