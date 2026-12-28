import { useCallback, useEffect, useRef } from "react";

const RETRY_MS = 60_000;

/** Brings a link up to date, and tries again a minute later for as long as that fails, without waiting for an edit. */
export function useRepublish(links: { getState: () => { keepCurrent: () => Promise<void>; problem: string | null } }): () => void {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(
    function run() {
      clearTimeout(timer.current);
      void links.getState().keepCurrent().then(() => {
        if (links.getState().problem) timer.current = setTimeout(run, RETRY_MS);
      });
    },
    [links],
  );
}
