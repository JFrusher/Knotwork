import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { Artefact } from "../core/data/artefacts";
import type { Template } from "../core/types";
import { hasOverrides } from "../core/template/overrides";
import { useStationery } from "../state/store";
import { cardStatus, matchesFilter, matchesQuery, type CardFilter, type CardStatus } from "./cardList";
import styles from "./RowsDrawer.module.css";

interface RowsDrawerProps {
  artefacts: Artefact[];
  /** The design `artefacts` were made from, so a drag that has not settled leaves this list alone. */
  template: Template;
  /** 0..1 per artefact, from the analysis pass. Empty until it has run. */
  headroom: number[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

/**
 * D3 and D4: the list of what will be printed, with the fit heatmap over it.
 *
 * Selection is shared with the canvas — clicking a row drives the card preview,
 * so "which row am I looking at" stops being something held in the head.
 *
 * The heatmap is the cheap way to find the six problem names in two thousand:
 * one cell per artefact, coloured by how far its tightest text had to shrink.
 */
export const RowsDrawer = memo(function RowsDrawer({ artefacts, template, headroom, selectedIndex, onSelect }: RowsDrawerProps) {
  const { rowIds, merged, combineRows, splitRow } = useStationery(
    useShallow((s) => ({
      rowIds: s.rowIds,
      merged: s.merged,
      combineRows: s.combineRows,
      splitRow: s.splitRow,
    })),
  );
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [filter, setFilter] = useState<CardFilter>("all");
  const [query, setQuery] = useState("");
  const activeRow = useRef<HTMLLIElement>(null);

  // Paging with Next moves the selection; keep it in view in the list too.
  useEffect(() => {
    if (open) activeRow.current?.scrollIntoView({ block: "nearest" });
  }, [open, selectedIndex]);

  const lines = useMemo(
    () =>
      artefacts.map((artefact, index) => ({
        artefact,
        index,
        status: cardStatus(artefact, headroom[index]),
        edited: hasOverrides(template, artefact.rowId),
      })),
    [artefacts, headroom, template],
  );

  if (artefacts.length === 0) return null;

  const count = (f: CardFilter) => lines.filter((l) => matchesFilter(f, l.status, l.edited)).length;
  const unseated = count("unseated");
  const overflowing = lines.filter((l) => l.status === "overflow").length;
  const shrunk = count("shrunk") - overflowing;
  const shown = lines.filter(
    (l) => matchesFilter(filter, l.status, l.edited) && matchesQuery(query, l.artefact),
  );

  const toggle = (index: number) => {
    setPicked((current) =>
      current.includes(index) ? current.filter((i) => i !== index) : [...current, index],
    );
  };

  const chips: Array<[CardFilter, string]> = [
    ["all", "All"],
    ["unseated", "No table"],
    ["shrunk", "Shrunk"],
    ["edited", "Edited"],
  ];

  return (
    <details className={styles.drawer} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={styles.summary}>
        <span className={styles.heading}>
          Cards — {artefacts.length} <span className={styles.toggle}>{open ? "Hide list ▾" : "Show list ▴"}</span>
        </span>
        {/* The strip is visible with the drawer shut: it is the whole point. Each cell jumps to its card. */}
        <span className={styles.strip} aria-hidden="true">
          {lines.slice(0, 400).map((l) => (
            <i
              key={l.index}
              className={l.index === selectedIndex ? `${styles.cell} ${styles.cellActive}` : styles.cell}
              style={{ background: statusColour(l.status, headroom[l.index] ?? 1) }}
              title={l.artefact.label}
              onClick={(e) => {
                e.preventDefault();
                onSelect(l.index);
              }}
            />
          ))}
        </span>
        <span className={styles.counts}>
          {unseated > 0 && <strong className={styles.warn}>{unseated} no table</strong>}
          {overflowing > 0 && <strong className={styles.bad}>{unseated > 0 && " · "}{overflowing} will not fit</strong>}
          {shrunk > 0 && `${unseated + overflowing > 0 ? " · " : ""}${shrunk} shrunk to fit`}
        </span>
      </summary>

      {/* An overlay on the sheet side, so opening the list never squeezes the card. */}
      <div className={styles.panel}>
        <div className={styles.tools}>
          <input
            type="search"
            className={styles.search}
            placeholder="Find a name or table"
            aria-label="Find a card"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className={styles.chips} role="group" aria-label="Show">
            {chips.map(([id, name]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                className={filter === id ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                onClick={() => setFilter(id)}
              >
                {name} {id === "all" ? lines.length : count(id)}
              </button>
            ))}
          </div>
        </div>

        {picked.length >= 2 && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                combineRows(picked.flatMap((i) => artefacts[i]?.rowIndexes ?? []));
                setPicked([]);
              }}
            >
              Combine {picked.length} onto one artefact
            </button>
            <button type="button" className={styles.button} onClick={() => setPicked([])}>
              Clear selection
            </button>
          </div>
        )}

        <ul className={styles.list}>
          {shown.map(({ artefact, index, status, edited }) => {
            const isMerged = Boolean(merged[artefact.rowId]);
            return (
              <li
                key={artefact.key}
                ref={index === selectedIndex ? activeRow : undefined}
                className={index === selectedIndex ? `${styles.row} ${styles.active}` : styles.row}
              >
                <input
                  type="checkbox"
                  aria-label={`Select ${artefact.label}`}
                  checked={picked.includes(index)}
                  onChange={() => toggle(index)}
                />
                <button type="button" className={styles.label} onClick={() => onSelect(index)}>
                  <i
                    className={styles.dot}
                    style={{ background: statusColour(status, headroom[index] ?? 1) }}
                    aria-hidden="true"
                  />
                  <span className={styles.name}>{artefact.label}</span>
                  <span className={styles.table}>{artefact.row.Table}</span>
                  {status === "unseated" && <span className={styles.tagWarn}>no table</span>}
                  {status === "overflow" && <span className={styles.tagBad}>will not fit</span>}
                  {edited && (
                    <span className={styles.tag} title="This row has its own design tweaks">
                      edited
                    </span>
                  )}
                </button>
                {isMerged && (
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => splitRow(artefact.rowId)}
                  >
                    Split
                  </button>
                )}
              </li>
            );
          })}
          {shown.length === 0 && <li className={styles.none}>No card matches.</li>}
        </ul>
        {rowIds.length > artefacts.length && (
          <p className={styles.note}>
            {rowIds.length} rows are grouped into {artefacts.length} artefacts.
          </p>
        )}
      </div>
    </details>
  );
});

/**
 * Green at full size, amber as it shrinks, red when it overflowed, grey when the
 * guest has no table. The scale is deliberately blunt: a "look here" signal.
 */
function statusColour(status: CardStatus, headroom: number): string {
  if (status === "unseated") return "#8a8f98";
  if (status === "overflow") return "#b3261e";
  if (headroom >= 0.999) return "#c8d6c2";
  if (headroom >= 0.9) return "#e8d9a0";
  return "#e0a458";
}
