import type { TimelineDoc } from "../model/types";
import { conflicts, type Conflict, type ConflictOptions } from "./conflicts";
import { resolve, type ResolvedBlock } from "./resolve";

export type Change =
  | { type: "shift"; blockId: string; deltaMin: number }
  | { type: "setAnchor"; blockId: string; anchorMin: number | null }
  | { type: "setDuration"; blockId: string; durationMin: number };

/** Applies a change to a copy. The input document is never touched. */
export function applyChange(doc: TimelineDoc, change: Change): TimelineDoc {
  return {
    ...doc,
    blocks: doc.blocks.map((block) => {
      if (block.id !== change.blockId) return block;
      switch (change.type) {
        case "shift": {
          if (block.anchorMin !== null) return { ...block, anchorMin: block.anchorMin + change.deltaMin };
          if (block.gapMin + change.deltaMin >= 0) return { ...block, gapMin: block.gapMin + change.deltaMin };
          // Pulled up past the end of the block before it: a floating block cannot
          // go there, so it is pinned to the clock at the time it was dragged to.
          const start = resolve(doc).find((entry) => entry.id === block.id)?.startMin ?? 0;
          return { ...block, anchorMin: Math.max(0, start + change.deltaMin) };
        }
        case "setAnchor":
          return { ...block, anchorMin: change.anchorMin };
        case "setDuration":
          return { ...block, durationMin: Math.max(0, change.durationMin) };
      }
    }),
  };
}

export interface WhatIf {
  before: ResolvedBlock[];
  after: ResolvedBlock[];
  /** The document the change would produce, ready to commit. */
  doc: TimelineDoc;
  /** Blocks whose start or length would change. */
  movedIds: string[];
  /** Conflicts the change would introduce, not ones already present. */
  newConflicts: Conflict[];
}

/**
 * Answers "what happens if I move this" without committing. Pure — the drag
 * interaction calls this on every pointer move and throws the result away.
 */
export function whatIf(
  doc: TimelineDoc,
  change: Change,
  options: ConflictOptions = {},
): WhatIf {
  const next = applyChange(doc, change);
  const before = resolve(doc);
  const after = resolve(next);

  // Moved or lengthened: either way the block is drawn somewhere new.
  const extentBefore = new Map(before.map((entry) => [entry.id, `${entry.startMin}-${entry.endMin}`]));
  const movedIds = after
    .filter((entry) => extentBefore.get(entry.id) !== `${entry.startMin}-${entry.endMin}`)
    .map((entry) => entry.id);

  const existing = new Set(conflicts(before, doc, options).map(signature));
  const newConflicts = conflicts(after, next, options).filter(
    (conflict) => !existing.has(signature(conflict)),
  );

  return { before, after, doc: next, movedIds, newConflicts };
}

function signature(conflict: Conflict): string {
  return `${conflict.kind}:${[...conflict.blockIds].sort().join(",")}`;
}
