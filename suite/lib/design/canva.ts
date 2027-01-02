/** Where a couple draws their own card. A plain link: nothing about the wedding goes with it. */
export const CANVA_URL = "https://www.canva.com/";

/** Canva's limits on a custom size. https://www.canva.dev/docs/connect/api-reference/designs/create-design/ */
const MAX_SIDE = 8000;
const MAX_AREA = 25_000_000;

interface Box {
  widthMm: number;
  heightMm: number;
}

/** What the artwork has to cover: the card and the bleed a print shop trims off. */
export function withBleed(card: Box & { bleedMm: number }): Box {
  return { widthMm: card.widthMm + 2 * card.bleedMm, heightMm: card.heightMm + 2 * card.bleedMm };
}

/** The pixel size to draw at: 300 dpi, or the most Canva allows in the same shape. */
export function artworkPixels(box: Box): { w: number; h: number } {
  const w = (box.widthMm / 25.4) * 300;
  const h = (box.heightMm / 25.4) * 300;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h)));
  // Nearest pixel at full size; rounded down when scaled, so it cannot creep back over the limit.
  const round = scale === 1 && Math.round(w) * Math.round(h) <= MAX_AREA ? Math.round : Math.floor;
  return { w: round(w * scale), h: round(h * scale) };
}

/** Whether a picture is the card's shape; `cover` crops the 2% or less that is left over. */
export function fitsCard(picture: { w: number; h: number }, box: Box): boolean {
  return Math.abs(picture.w / picture.h / (box.widthMm / box.heightMm) - 1) <= 0.02;
}

/** At least half the asked size (150 dpi for a card): below that a print is visibly soft. */
export function sharpEnough(picture: { w: number; h: number }, box: Box): boolean {
  const asked = artworkPixels(box);
  return picture.w >= Math.floor(asked.w / 2) && picture.h >= Math.floor(asked.h / 2);
}
