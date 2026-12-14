import { useEffect, useState } from "react";

/**
 * `value`, but only once it has stopped changing for `ms`.
 *
 * For work too heavy to run on every frame of a drag: it runs when the pointer
 * pauses or lets go, and not before.
 */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
