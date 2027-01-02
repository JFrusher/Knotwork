import { useEffect, useState } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { Switch } from "./switches";

/** Whether a switched feature is on here: off until the server says so, asked again when the wedding changes. */
export function useSwitch(name: Switch): boolean {
  const wedding = useKnotworkStore((s) => s.weddingId);
  const [answer, setAnswer] = useState<{ wedding: string | null; on: boolean } | null>(null);
  useEffect(() => {
    let stale = false;
    void fetch(`/api/switches/${name}${wedding ? `?wedding=${encodeURIComponent(wedding)}` : ""}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`The ${name} switch answered ${response.status}.`);
        const { on } = (await response.json()) as { on: boolean };
        if (!stale) setAnswer({ wedding, on });
      })
      // Offline: nothing to report, and the feature stays off.
      .catch((error: unknown) => {
        if (!(error instanceof TypeError)) throw error;
      });
    return () => {
      stale = true;
    };
  }, [name, wedding]);
  // Another wedding's answer is not this one's.
  return answer?.wedding === wedding && answer.on;
}
