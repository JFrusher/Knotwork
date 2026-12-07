import type { Timeline } from "@/lib/model/timeline";
import { newId } from "@/lib/model/ids";
import { DEFAULT_BLOCK_OUTPUTS } from "@/apps/timeline/core/model/defaults";

/**
 * The Timeline's edits a phone list can make. A time typed on a phone pins
 * the block to it, as dragging it to a time does on a wide screen.
 */
type Patch = Partial<Pick<Timeline["blocks"][number], "label" | "location" | "durationMin" | "anchorMin">>;

export const patchBlock = (timeline: Timeline, id: string, patch: Patch): Timeline => ({
  ...timeline,
  blocks: timeline.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
});

export function addBlock(timeline: Timeline, atMin: number): Timeline {
  const block = {
    id: newId("blk"),
    label: "New moment",
    durationMin: 30,
    anchorMin: atMin,
    gapMin: 0,
    bufferMin: 0,
    lane: timeline.lanes[0]!,
    tags: [],
    location: "",
    notes: "",
    outputs: [...DEFAULT_BLOCK_OUTPUTS],
  };
  return { ...timeline, blocks: [...timeline.blocks, block] };
}

export const removeBlock = (timeline: Timeline, id: string): Timeline => ({
  ...timeline,
  blocks: timeline.blocks.filter((block) => block.id !== id),
});
