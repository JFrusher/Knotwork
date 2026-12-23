import { z } from "zod";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { contrastRatio } from "@/apps/stationery/core/print/contrast";

/**
 * The parts a couple's style is made of. Any colour set goes with any lettering
 * and any layout, so every set must be readable by itself (`kit.test.ts`).
 */

/** A colour as it is stored. Checked wherever one is read, because it ends up in a page's CSS. */
export const COLOUR = z.string().regex(/^#[0-9a-f]{6}$/i);

/** One set of colours, by the job each does. */
export interface Palette {
  /** Behind everything. */
  ground: string;
  /** Behind a part that stands apart from the page. */
  panel: string;
  text: string;
  quiet: string;
  accent: string;
  /** Rules, borders and shapes. Often too pale to read, so never for words. */
  line: string;
}

export const COLOUR_IDS = ["gold", "sage", "blush", "navy", "terracotta", "burgundy", "dusty-blue", "mono", "forest", "lavender", "coral", "copper"] as const;
export type ColourId = (typeof COLOUR_IDS)[number];

export const COLOURS: Record<ColourId, Palette & { title: string }> = {
  gold: { title: "Gold and ivory", ground: "#fffdf8", panel: "#f6efdf", text: "#2b2620", quiet: "#625d55", accent: "#4a3b22", line: "#b49a6a" },
  sage: { title: "Sage", ground: "#ffffff", panel: "#eef2ec", text: "#25302a", quiet: "#59645c", accent: "#46564a", line: "#a9b5a8" },
  blush: { title: "Blush", ground: "#f4e9e4", panel: "#fffaf7", text: "#3a2622", quiet: "#75493f", accent: "#7d4a40", line: "#c99a90" },
  navy: { title: "Navy and silver", ground: "#fbfcfd", panel: "#eef1f5", text: "#1b2536", quiet: "#545f70", accent: "#26406b", line: "#a9b4c4" },
  terracotta: { title: "Terracotta", ground: "#fdf6f0", panel: "#f8e8dc", text: "#33231b", quiet: "#74564a", accent: "#96432a", line: "#d3a084" },
  burgundy: { title: "Burgundy", ground: "#fdf8f6", panel: "#f6eaea", text: "#2f1a1e", quiet: "#6e5257", accent: "#6f1d34", line: "#c39aa2" },
  "dusty-blue": { title: "Dusty blue", ground: "#f5f8fa", panel: "#e6eef3", text: "#22303a", quiet: "#54646f", accent: "#3b5f78", line: "#a3bac8" },
  mono: { title: "Black and white", ground: "#ffffff", panel: "#f4f3f1", text: "#171613", quiet: "#595754", accent: "#171613", line: "#a8a29a" },
  forest: { title: "Forest green", ground: "#fbfaf5", panel: "#eceee3", text: "#1c2a20", quiet: "#525e52", accent: "#1f4a32", line: "#b7a46a" },
  lavender: { title: "Lavender", ground: "#faf8fd", panel: "#efeaf6", text: "#2a2435", quiet: "#605871", accent: "#584578", line: "#b9aad0" },
  coral: { title: "Coral", ground: "#fff8f5", panel: "#fdebe4", text: "#38221d", quiet: "#75524a", accent: "#a63a28", line: "#ee9c85" },
  copper: { title: "Charcoal and copper", ground: "#fbfaf9", panel: "#f1edea", text: "#24211f", quiet: "#5c5653", accent: "#3a3634", line: "#b87b56" },
};

/** Fonts by their Stationery id (`apps/stationery/assets/fonts`): one for names and headings, one for the rest. */
export const LETTERING_IDS = ["flowing", "handwritten", "clean", "bookish", "elegant", "bold", "airy", "timeless", "storybook"] as const;
export type LetteringId = (typeof LETTERING_IDS)[number];

export const LETTERING: Record<LetteringId, { title: string; heading: string; body: string; strong: string }> = {
  flowing: { title: "Flowing", heading: "great-vibes", body: "crimson", strong: "crimson-semibold" },
  handwritten: { title: "Handwritten", heading: "parisienne", body: "crimson", strong: "crimson-semibold" },
  clean: { title: "Clean", heading: "marcellus", body: "lato", strong: "lato" },
  bookish: { title: "Bookish", heading: "crimson-semibold", body: "crimson", strong: "crimson-semibold" },
  elegant: { title: "Elegant", heading: "cormorant", body: "lato", strong: "lato" },
  bold: { title: "Bold", heading: "playfair", body: "lato", strong: "lato" },
  airy: { title: "Airy", heading: "great-vibes", body: "lato", strong: "lato" },
  timeless: { title: "Timeless", heading: "marcellus", body: "crimson", strong: "crimson-semibold" },
  storybook: { title: "Storybook", heading: "playfair", body: "crimson", strong: "crimson-semibold" },
};

/** How big each face has to be set to look the size the others do: display faces run large or small. */
export const FACE_SCALE: Record<string, number> = {
  "great-vibes": 1.12,
  parisienne: 0.98,
  marcellus: 0.82,
  "crimson-semibold": 0.9,
  cormorant: 0.98,
  playfair: 0.8,
  crimson: 0.95,
  lato: 0.84,
};

/** One part of a style: a colour's job, or a face. `strong` stands out from the body beside it, where there is a face that does. */
export type Part = keyof Palette | "heading" | "body" | "strong";

/** What words need against the colour behind them (WCAG AA). */
export const READABLE = 4.5;

/** `by` of the way from one `#rrggbb` to another. */
function mix(from: string, to: string, by: number): string {
  const at = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(from, i) + (at(to, i) - at(from, i)) * by).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A palette from the couple's own two colours, such as a dress and a ribbon.
 *
 * `second` is kept exactly, because nothing is read in it. `main` carries
 * words, so it is kept only if it can be read, and otherwise darkened until it can.
 */
export function ownPalette(main: string, second: string): Palette {
  const ground = mix(main, "#ffffff", 0.96);
  const panel = mix(main, "#ffffff", 0.88);
  const readable = (ink: string): string =>
    Math.min(contrastRatio(ink, ground), contrastRatio(ink, panel)) >= READABLE ? ink : readable(mix(ink, "#000000", 0.05));
  return { ground, panel, text: readable(mix(main, "#000000", 0.8)), quiet: readable(mix(main, "#000000", 0.5)), accent: readable(main), line: second };
}
