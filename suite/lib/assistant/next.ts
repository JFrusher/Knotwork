/** The longest follow-up she may suggest: a line in the box, not a paragraph. */
export const NEXT_MAX = 80;

/** What she suggests they ask next, from `[[next:…]]` at the end of her answer. Null when she gave none. */
export function nextIn(text: string): string | null {
  const found = /\[\[next:([^\]]+)\]\]/.exec(text)?.[1]?.trim();
  return found && found.length <= NEXT_MAX && !/[\[|]/.test(found) ? found : null;
}
