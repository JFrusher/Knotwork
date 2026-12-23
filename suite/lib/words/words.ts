import type { Event } from "@jfrusher/knotwork";

export type Words = "uk" | "us";

/** UK on the left, US on the right; matched at the start of a word, so "colours" and "favourite" follow. */
const US: Array<[RegExp, string]> = [
  [/\ban order of service\b/g, "a program"],
  [/\bAn order of service\b/g, "A program"],
  [/\ba registrar\b/g, "an officiant"],
  [/\border of service\b/g, "program"],
  [/\bOrder of service\b/g, "Program"],
  [/\borders of service\b/g, "programs"],
  [/\bregistrar\b/g, "officiant"],
  [/\bRegistrar\b/g, "Officiant"],
  [/\bcolour/g, "color"],
  [/\bColour/g, "Color"],
  [/\brecolour/g, "recolor"],
  [/\bRecolour/g, "Recolor"],
  [/\bfavour/g, "favor"],
  [/\bplasters\b/g, "band-aids"],
  [/\bFavour/g, "Favor"],
];

/**
 * The couple's choice, or, until they make one, the browser's English. Many UK
 * browsers say "en-US" too, so the clock's time zone has to be American as well.
 */
export function wordsOf(event: Pick<Event, "words">): Words {
  return event.words ?? browserWords();
}

// Every subscriber of the store runs its selector on every write, and a drag writes every frame:
// building an Intl.DateTimeFormat each time cost ~25ms a frame. The browser's English does not change.
let browserDefault: Words | undefined;
export function browserWords(): Words {
  if (browserDefault) return browserDefault;
  if (typeof navigator === "undefined") return "uk";
  const american = navigator.language === "en-US" && Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("America/");
  return (browserDefault = american ? "us" : "uk");
}

/** The locale a couple's dates and clocks follow. */
export const localeOf = (words: Words): string => (words === "us" ? "en-US" : "en-GB");

/** UK text as this couple reads it. The suite is written in UK English, so "uk" is the text as written. */
export function say(text: string, words: Words): string {
  return words === "uk" ? text : US.reduce((out, [uk, us]) => out.replace(uk, us), text);
}
