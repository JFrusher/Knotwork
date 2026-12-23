"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Redo2, Undo2 } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ChromeFill } from "./chrome";

/**
 * The undo control in the header, on the pages and tools that edit the
 * wedding.
 *
 * One pair of buttons rather than four, because two undo buttons on one screen
 * is worse than either alone. Every tool and page now edits the wedding itself
 * and keeps no history of its own, so there is one history to drive: the
 * wedding's. It is shared, so the next undo may take back an edit made in
 * another tool; each step says what it takes back ("Undo rename table"),
 * which is the difference between a safe button and a surprise.
 */
export function ToolUndo() {
  const past = useKnotworkStore((s) => s.past);
  const future = useKnotworkStore((s) => s.future);
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;
  const undoLabel = past[past.length - 1]?.label;
  const redoLabel = future[future.length - 1]?.label;
  const undoText = canUndo ? `Undo${undoLabel ? ` ${undoLabel}` : ""}` : "Nothing to undo";
  const redoText = canRedo ? `Redo${redoLabel ? ` ${redoLabel}` : ""}` : "Nothing to redo";
  const pathname = usePathname();

  useEffect(() => {
    // Seating, Stationery and Timeline read these keys themselves, with their own rules.
    if (["/seating", "/stationery", "/timeline"].includes(pathname)) return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!(event.ctrlKey || event.metaKey) || (key !== "z" && key !== "y")) return;
      // In a text field, Ctrl+Z takes back the typing; behind an open dialog, nothing is in view to undo.
      if ((event.target as Element).closest('input:not([type="checkbox"], [type="radio"]), textarea, [contenteditable], dialog[open]')) return;
      event.preventDefault();
      const store = useKnotworkStore.getState();
      if (key === "y" || event.shiftKey) store.redo();
      else store.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname]);

  return (
    <ChromeFill name="tool-undo">
      <button
        type="button"
        onClick={() => useKnotworkStore.getState().undo()}
        disabled={!canUndo}
        title={undoText}
        aria-label={undoText}
        className="inline-flex items-center rounded p-1.5 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center text-slate transition hover:bg-stone hover:text-charcoal disabled:pointer-events-none disabled:opacity-30"
      >
        <Undo2 size={16} />
      </button>
      <button
        type="button"
        onClick={() => useKnotworkStore.getState().redo()}
        disabled={!canRedo}
        title={redoText}
        aria-label={redoText}
        className="inline-flex items-center rounded p-1.5 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center text-slate transition hover:bg-stone hover:text-charcoal disabled:pointer-events-none disabled:opacity-30"
      >
        <Redo2 size={16} />
      </button>
    </ChromeFill>
  );
}
