import { useEffect, useRef, useState } from "react";
import { currentDoc, useStore } from "../../state/store";

/** Drags land on five-minute marks; a wedding is not planned to the second. */
export const SNAP_MIN = 5;

/** Pixels dragged down the page to minutes moved, snapped. */
export function minutesFromDelta(dPx: number, pxPerMin: number, snapMin = SNAP_MIN): number {
  if (pxPerMin <= 0) return 0;
  return Math.round(dPx / pxPerMin / snapMin) * snapMin;
}

interface DragState {
  blockId: string;
  /** Move the block, or pull its bottom edge to change how long it runs. */
  mode: "move" | "resize";
  startDurationMin: number;
  deltaMin: number;
}

/**
 * Vertical drag on a block. Every pointer move runs a what-if against a copy
 * of the document; nothing is committed until the pointer comes up, and Escape
 * throws the whole thing away.
 */
export function useDragBlock(pxPerMin: number) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const origin = useRef(0);
  const previewChange = useStore((state) => state.previewChange);
  const commitPreview = useStore((state) => state.commitPreview);
  const cancelPreview = useStore((state) => state.cancelPreview);

  useEffect(() => {
    if (!drag) return;

    const onMove = (event: PointerEvent) => {
      const deltaMin = minutesFromDelta(event.clientY - origin.current, pxPerMin);
      setDrag((current) => (current ? { ...current, deltaMin } : current));
      previewChange(
        drag.mode === "move"
          ? { type: "shift", blockId: drag.blockId, deltaMin }
          : // Never to nothing: that would turn the block into a moment.
            { type: "setDuration", blockId: drag.blockId, durationMin: Math.max(SNAP_MIN, drag.startDurationMin + deltaMin) },
      );
    };

    const onUp = () => {
      // Nothing to keep when it ends where it began: no history step, no redo lost.
      const lengthKept =
        drag.mode === "resize" && Math.max(SNAP_MIN, drag.startDurationMin + drag.deltaMin) === drag.startDurationMin;
      if (drag.deltaMin === 0 || lengthKept) cancelPreview();
      else commitPreview(drag.mode === "move" ? "moving a block" : "a block's length");
      setDrag(null);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      cancelPreview();
      setDrag(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [drag, pxPerMin, previewChange, commitPreview, cancelPreview]);

  const begin = (mode: DragState["mode"]) => (blockId: string, clientY: number) => {
    origin.current = clientY;
    const block = currentDoc().blocks.find((entry) => entry.id === blockId);
    setDrag({ blockId, mode, startDurationMin: block?.durationMin ?? 0, deltaMin: 0 });
  };

  return { drag, start: begin("move"), startResize: begin("resize") };
}
