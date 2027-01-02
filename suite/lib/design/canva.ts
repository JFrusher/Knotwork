/** Where a couple draws their own card. A plain link: nothing about the wedding goes with it. */
export const CANVA_URL = "https://www.canva.com/";

/** The largest custom size Canva takes, in pixels. https://www.canva.com/help/design-from-scratch/ */
const MAX_W = 8000;
const MAX_H = 3125;

/** The pixel size to draw a card at: 300 dpi, or the most Canva allows in the same shape. */
export function artworkPixels(card: { widthMm: number; heightMm: number }): { w: number; h: number } {
  const w = (card.widthMm / 25.4) * 300;
  const h = (card.heightMm / 25.4) * 300;
  const scale = Math.min(1, MAX_W / w, MAX_H / h);
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

/** Whether a picture is the card's shape, within what a trim would hide. */
export function fitsCard(picture: { w: number; h: number }, card: { widthMm: number; heightMm: number }): boolean {
  return Math.abs(picture.w / picture.h / (card.widthMm / card.heightMm) - 1) <= 0.02;
}
