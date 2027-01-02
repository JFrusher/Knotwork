import { useEffect } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useNewSeating } from "./useNewSeating";

/** Asks again whenever the wedding that is open changes. Mounted once, by Charis. */
export function useAskNewSeating(): void {
  const wedding = useKnotworkStore((s) => s.weddingId);
  useEffect(() => {
    let stale = false;
    // Another wedding's answer is not this one's.
    useNewSeating.setState({ on: false });
    void fetch(`/api/switches/seating${wedding ? `?wedding=${encodeURIComponent(wedding)}` : ""}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`The seating switch answered ${response.status}.`);
        const { on } = (await response.json()) as { on: boolean };
        if (!stale) useNewSeating.setState({ on });
      })
      // Offline: nothing to report, and today's seating stands.
      .catch((error: unknown) => {
        if (!(error instanceof TypeError)) throw error;
      });
    return () => {
      stale = true;
    };
  }, [wedding]);
}
