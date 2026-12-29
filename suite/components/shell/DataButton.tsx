"use client";

import { Database } from "lucide-react";
import { useShallow } from "zustand/shallow";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { saveState } from "@/lib/store/saveState";

/**
 * Where the header says the wedding is not saved. A button only then: a failed
 * save, a conflict with a partner and a lost connection are each dealt with on
 * the page it opens.
 */

const BUTTON = {
  warn: "border-warn/50 bg-warn-soft text-charcoal hover:border-warn",
  danger: "border-danger/50 bg-danger-soft text-charcoal hover:border-danger",
};

export function DataButton({ onOpen }: { onOpen: () => void }) {
  const state = useKnotworkStore(
    useShallow((s) =>
      saveState({
        status: s.status,
        error: s.error,
        saveError: s.saveError,
        savedAt: s.savedAt,
        cloudStatus: s.cloudStatus,
        cloudError: s.cloudError,
        assetsUnsent: s.assetsUnsent,
      }),
    ),
  );
  const needsYou = state.tone === "warn" || state.tone === "danger";

  return (
    <>
      {/* All well: no button, since Settings already leads to the same page. The state stays readable. */}
      {!needsYou ? (
        <span className="sr-only">{state.detail}</span>
      ) : (
      <button
        type="button"
        onClick={onOpen}
        title={state.detail}
        aria-label={`${state.label}. ${state.detail}`}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-2.5 py-1.5 text-sm transition pointer-coarse:min-h-11 ${BUTTON[state.tone as "warn" | "danger"]}`}
      >
        <Database size={15} aria-hidden />
        {state.label}
      </button>
      )}
      {/* Announced only when it needs someone. "Synced" after every keystroke
          would be read aloud after every keystroke. */}
      <span role="status" className="sr-only">
        {needsYou ? `${state.label}. ${state.detail}` : ""}
      </span>
    </>
  );
}
