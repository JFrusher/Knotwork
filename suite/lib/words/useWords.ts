import { useSyncExternalStore } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { browserWords, say, wordsOf, type Words } from "./words";

// The browser's English does not change, so there is nothing to listen for.
const noChanges = () => () => {};

/**
 * The open wedding's choice. Until one is made, the browser's English — but the
 * server has no browser, so React must first take its page over in UK English.
 */
export function useWords(): Words {
  const chosen = useKnotworkStore((s) => s.doc.event.words);
  const browser = useSyncExternalStore(noChanges, browserWords, () => "uk" as const);
  return chosen ?? browser;
}

/** `say` bound to the open wedding's choice. */
export function useSay(): (text: string) => string {
  const words = useWords();
  return (text) => say(text, words);
}

/** The open wedding's choice, read once, for text made outside a component. */
export function currentWords(): Words {
  return wordsOf(useKnotworkStore.getState().doc.event);
}
