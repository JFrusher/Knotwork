/** Words typed on the planner's front page, carried to her box in the wedding they are about. In session storage, so they never reach an address. */
const KEY = "knotwork.charis";

export const handToCharis = (weddingId: string, words: string) => sessionStorage.setItem(KEY, JSON.stringify({ weddingId, words }));

/** The words, once, and only in the wedding they were meant for. */
export function takeForCharis(weddingId: string): string | null {
  const kept = sessionStorage.getItem(KEY);
  const held = kept ? (JSON.parse(kept) as { weddingId: string; words: string }) : null;
  if (held?.weddingId !== weddingId) return null;
  sessionStorage.removeItem(KEY);
  return held.words;
}
