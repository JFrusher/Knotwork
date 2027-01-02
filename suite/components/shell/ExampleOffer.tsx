"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Compass } from "lucide-react";
import { useConfirm } from "@/components/ui/Confirm";
import { QUIET_ACTION } from "@/components/ui/actions";
import { hasContent, summarise } from "@/lib/model/content";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { GUESTS, TOOLS } from "@/lib/tools";
import { loadExampleWedding } from "@/lib/tour/exampleWedding";
import { useTour } from "@/lib/tour/useTour";

/**
 * Nothing in the wedding and on no account: when the front page is the welcome.
 * Only once ready: an unreadable wedding is kept as it was found, and
 * summarising it would throw — the dashboard is where that is reported.
 */
export function useNothingYet(): boolean {
  const status = useKnotworkStore((s) => s.status);
  const raw = useKnotworkStore((s) => s.raw);
  const saved = useKnotworkStore((s) => s.weddingId !== null);
  return useMemo(() => status === "ready" && !saved && !hasContent(summarise(raw)), [status, raw, saved]);
}

// Not setup: loading the example from there would drop what has been typed and not yet saved.
const OFFERED_ON = new Set([GUESTS.href, ...TOOLS.map((tool) => tool.href), "/settings"]);

/** The front page's way into the example, for someone who went past it to an empty page. */
export function ExampleOffer() {
  const pathname = usePathname();
  const empty = useNothingYet();
  if (!empty || !OFFERED_ON.has(pathname)) return null;
  return (
    <div className="flex justify-center px-4 pt-4 print:hidden">
      <ExploreTheExample />
    </div>
  );
}

export function ExploreTheExample() {
  // Only the overview's few steps: "1 of 29" put people off before the first. "Take a tour" still walks every tool.
  const { start } = useTour();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The welcome shows while a stored wedding may still be loading: until it has, "empty" is not known.
  const ready = useKnotworkStore((s) => s.status !== "idle" && s.status !== "loading");

  async function explore() {
    setBusy(true);
    setError(null);
    try {
      if ((await loadExampleWedding(confirm)) === "loaded") start("shell");
    } catch (cause) {
      reportError(cause, "loading the example wedding");
      setError(cause instanceof Error ? cause.message : "The example wedding could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      <button type="button" onClick={() => void explore()} disabled={busy || !ready} className={QUIET_ACTION}>
        <Compass size={17} aria-hidden /> {busy ? "Opening the example..." : "Explore the example wedding"}
      </button>
      {error && (
        <p role="alert" className="mt-3 rounded border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
          {error}
        </p>
      )}
    </div>
  );
}
