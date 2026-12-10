import { formatClock, formatDuration } from "@/lib/minutes";
import type { Block } from "../core/model/types";
import type { ResolvedBlock } from "../core/schedule/resolve";

/** The resolved day as chronological plain text for a group chat. */
export function timelineText(
  coupleNames: string,
  blocks: readonly Block[],
  resolved: readonly ResolvedBlock[],
): string {
  const blocksById = new Map(blocks.map((block) => [block.id, block]));
  const lines = [coupleNames ? `The day — ${coupleNames}` : "The day"];
  const ordered = resolved
    .map((entry, order) => ({ entry, order, block: blocksById.get(entry.id) }))
    .filter((row): row is typeof row & { block: Block } => row.block !== undefined)
    .sort((a, b) => a.entry.startMin - b.entry.startMin || a.order - b.order);

  if (ordered.length === 0) return lines.join("\n");

  lines.push("");
  for (const { block, entry } of ordered) {
    const duration = entry.contentEndMin - entry.startMin;
    const details = [
      `${formatClock(entry.startMin)}  ${block.label}${duration > 0 ? ` (${formatDuration(duration)})` : ""} — ${block.lane}`,
      block.location.trim(),
    ]
      .filter(Boolean)
      .join(" · ");
    lines.push(details);
  }

  return lines.join("\n");
}
