import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { say, wordsOf, type Words } from "./words";

/** The open wedding's choice. */
export function useWords(): Words {
  return useKnotworkStore((s) => wordsOf(s.doc.event));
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
