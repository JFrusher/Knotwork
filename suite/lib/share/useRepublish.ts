import { useCallback, useEffect, useRef } from "react";

const RETRY_MS = 60_000;
/** Then it waits for the next edit: some refusals, such as being signed out, never clear on their own. */
const RETRIES = 5;

/** Brings a link up to date, and after a failure tries again each minute, without waiting for an edit. */
export function useRepublish(links: { getState: () => { keepCurrent: () => Promise<void>; problem: string | null } }): () => void {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  return useCallback(
    function run(left: number = RETRIES) {
      clearTimeout(timer.current);
      void links.getState().keepCurrent().then(() => {
        if (!mounted.current || !links.getState().problem || left === 0) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => run(left - 1), RETRY_MS);
      });
    },
    [links],
  ) as () => void;
}
