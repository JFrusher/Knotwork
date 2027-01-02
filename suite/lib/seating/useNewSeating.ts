import { useEffect } from "react";
import { create } from "zustand";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/**
 * Whether this wedding has the new seating (the `seating` switch). Off until
 * the server has said it is on, so a page that cannot ask keeps today's.
 */
export const useNewSeating = create<{ on: boolean }>(() => ({ on: false }));

/** Asks again whenever the wedding that is open changes. Mounted once, by Charis. */
export function useAskNewSeating(): void {
  const wedding = useKnotworkStore((s) => s.weddingId);
  useEffect(() => {
    let stale = false;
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
