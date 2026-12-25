/** Words typed on the planner's front page, carried to her box in the wedding they are about. In session storage, so they never reach an address. */
const KEY = "knotwork.charis";

export const handToCharis = (words: string) => sessionStorage.setItem(KEY, words);

/** The words, once. */
export function takeForCharis(): string | null {
  const words = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return words;
}
