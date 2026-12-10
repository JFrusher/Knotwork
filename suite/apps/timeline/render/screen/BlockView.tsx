import type { PointerEvent } from "react";
import { useStore } from "../../state/store";
import type { Conflict } from "../../core/schedule/conflicts";
import type { ResolvedBlock } from "../../core/schedule/resolve";
import { isMoment, type Block } from "../../core/model/types";
import { formatClock, formatDuration } from "@/lib/minutes";
import { LABEL_PX, type BlockDetail } from "./labelPlacement";
import styles from "./BlockView.module.css";

/** A gap shorter than this is not worth drawing a leader for. */
const GAP_FLOOR_MIN = 10;

/** A block shorter than this has no room for its toolbar. */
const TOOLBAR_MIN_PX = 44;

interface Props {
  block: Block;
  entry: ResolvedBlock;
  fromMin: number;
  pxPerMin: number;
  selected: boolean;
  conflicts: Conflict[];
  /** How much of itself the box can hold — see labelPlacement. */
  detail: BlockDetail;
  /** Where its name hangs when the box holds nothing. Null: it holds its own. */
  labelTopPx: number | null;
  /** Minutes of air above this block in its lane. */
  gapBeforeMin: number;
  /** Ghosts show where a drag would land. They take no input. */
  ghost?: boolean;
  onSelect?: (id: string) => void;
  onDragStart?: (id: string, clientY: number) => void;
  onResizeStart?: (id: string, clientY: number) => void;
}

/** The name, typed over the block where it is. Enter keeps it, Escape or an empty name leaves it be. */
function RenameInput({ block }: { block: Block }) {
  const setRenaming = useStore((state) => state.setRenaming);
  const updateBlock = useStore((state) => state.updateBlock);
  const finish = (keep: boolean, value: string) => {
    setRenaming(null);
    const label = value.trim();
    if (keep && label && label !== block.label) updateBlock(block.id, { label });
  };
  return (
    <input
      className={styles.rename}
      aria-label="Block name"
      defaultValue={block.label}
      ref={(input) => input?.select()}
      // Dragging starts on the block's own button: typing here must not.
      onPointerDown={(event) => event.stopPropagation()}
      onBlur={(event) => finish(true, event.target.value)}
      onKeyDown={(event) => {
        // Enter that ends an IME composition is not a commit.
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") finish(true, event.currentTarget.value);
        if (event.key === "Escape") finish(false, "");
      }}
    />
  );
}

/** What can be done to the picked block, on the block. Short blocks leave it to the sidebar. */
function Toolbar({ block }: { block: Block }) {
  const setRenaming = useStore((state) => state.setRenaming);
  const toggleAnchor = useStore((state) => state.toggleAnchor);
  const deleteBlock = useStore((state) => state.deleteBlock);
  return (
    <span className={styles.toolbar}>
      <button type="button" title="Rename (or double-click)" onClick={() => setRenaming(block.id)}>
        Rename
      </button>
      <button
        type="button"
        aria-pressed={block.anchorMin !== null}
        title={block.anchorMin === null ? "Pin to the clock" : "Let it float after the block before"}
        onClick={() => toggleAnchor(block.id)}
      >
        {block.anchorMin === null ? "Pin" : "Unpin"}
      </button>
      <button type="button" title="Delete" aria-label={`Delete ${block.label}`} onClick={() => deleteBlock(block.id)}>
        ×
      </button>
    </span>
  );
}

export function BlockView({
  block,
  entry,
  fromMin,
  pxPerMin,
  selected,
  conflicts,
  detail,
  labelTopPx,
  gapBeforeMin,
  ghost = false,
  onSelect,
  onDragStart,
  onResizeStart,
}: Props) {
  const renaming = useStore((state) => state.renamingId === block.id);
  const setRenaming = useStore((state) => state.setRenaming);
  const top = (entry.startMin - fromMin) * pxPerMin;
  const contentHeight = Math.max(2, (entry.contentEndMin - entry.startMin) * pxPerMin);
  const bufferHeight = Math.max(0, (entry.endMin - entry.contentEndMin) * pxPerMin);

  const severity = conflicts.some((conflict) => conflict.severity === "conflict")
    ? "conflict"
    : conflicts.length > 0
      ? "advisory"
      : null;

  const moment = isMoment(block);

  const className = [
    styles.block,
    moment ? styles.moment : "",
    entry.anchored ? styles.anchored : styles.floating,
    selected ? styles.selected : "",
    ghost ? styles.ghost : "",
    severity === "conflict" ? styles.conflict : "",
    severity === "advisory" ? styles.advisory : "",
  ]
    .filter(Boolean)
    .join(" ");

  const press = (event: PointerEvent) => {
    if (ghost || event.button !== 0) return;
    onSelect?.(block.id);
    onDragStart?.(block.id, event.clientY);
  };

  // A moment has no height to put anything in, so it becomes a rule across the
  // lane with its name on it — the same object, drawn as a line.
  if (moment) {
    return (
      <div className={className} style={{ top }}>
        <button
          type="button"
          className={styles.momentChip}
          aria-pressed={selected}
          tabIndex={ghost ? -1 : 0}
          onClick={() => onSelect?.(block.id)}
          onPointerDown={press}
          onDoubleClick={() => !ghost && onSelect && setRenaming(block.id)}
        >
          <span className={styles.diamond} />
          {block.label}
          <span className={styles.times}>{formatClock(entry.startMin)}</span>
          {severity && (
            <span className={styles.assistive}>
              {severity === "conflict" ? "Has a clash" : "Has an advisory"}
            </span>
          )}
        </button>
        {renaming && <RenameInput block={block} />}
        {selected && !renaming && <Toolbar block={block} />}
      </div>
    );
  }

  return (
    <>
      {gapBeforeMin >= GAP_FLOOR_MIN && (
        <div
          className={styles.gap}
          style={{ top: top - gapBeforeMin * pxPerMin, height: gapBeforeMin * pxPerMin }}
          aria-hidden="true"
        >
          <span className={styles.gapLabel}>+{formatDuration(gapBeforeMin)}</span>
        </div>
      )}

      <div className={className} style={{ top, height: contentHeight + bufferHeight }}>
        <button
          type="button"
          className={styles.body}
          style={{ height: contentHeight }}
          aria-pressed={selected}
          // Named by its own text, so what is read out is what is shown; only a block too short for text needs a label.
          aria-label={detail === "outside" ? `${block.label}, ${formatClock(entry.startMin)}` : undefined}
          tabIndex={ghost ? -1 : 0}
          onClick={() => onSelect?.(block.id)}
          onPointerDown={press}
          onDoubleClick={() => !ghost && onSelect && setRenaming(block.id)}
        >
          {detail !== "outside" && (
            <span className={styles.label}>
              {block.label}
              {detail === "compact" && (
                <span className={styles.times}> {formatClock(entry.startMin)}</span>
              )}
            </span>
          )}
          {detail === "full" && (
            <span className={styles.times}>
              {" "}
              {formatClock(entry.startMin)} ·{" "}
              {formatDuration(entry.contentEndMin - entry.startMin)}
              {entry.squeezedMin > 0 && (
                <span className={styles.squeezed} title={`Squeezed by ${entry.squeezedMin} min`}>
                  {" "}
                  ↤{formatDuration(entry.squeezedMin)}
                </span>
              )}
            </span>
          )}
          {severity && (
            <span className={styles.assistive}>
              {severity === "conflict" ? " Has a clash" : " Has an advisory"}
            </span>
          )}
          {entry.anchored && <span className={styles.assistive}> Anchored to the clock</span>}
        </button>
        {renaming && <RenameInput block={block} />}
        {selected && !renaming && contentHeight >= TOOLBAR_MIN_PX && <Toolbar block={block} />}
        {!ghost && onResizeStart && (
          <span
            className={styles.resize}
            style={{ top: contentHeight - 6 }}
            title="Drag to change how long it runs"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.stopPropagation();
              onSelect?.(block.id);
              onResizeStart(block.id, event.clientY);
            }}
          />
        )}
        {bufferHeight > 0 && (
          <div className={styles.buffer} style={{ height: bufferHeight }} title="Contingency" />
        )}
      </div>

      {detail === "outside" && labelTopPx !== null && (
        <button
          type="button"
          className={styles.hangingLabel}
          style={{ top: labelTopPx, height: LABEL_PX }}
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => onSelect?.(block.id)}
          onPointerDown={press}
          onDoubleClick={() => !ghost && onSelect && setRenaming(block.id)}
        >
          {block.label}
          <span className={styles.times}>{formatClock(entry.startMin)}</span>
        </button>
      )}
    </>
  );
}
