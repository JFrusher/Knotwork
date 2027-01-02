"use client";

import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { CLOTH, KINDS } from "@/lib/tables/kinds";
import { placesAround, type PlaceAt } from "@/lib/tables/places";
import { CHAIR, itemStrokes, tableBounds, tablePath, type Stroke, type TableShape } from "@/lib/tables/shapes";
import type { SetupItem, TableSetup } from "@/lib/model/types";

/** Table drawings are in centimetres. */

// Lines keep one weight however close the drawing is looked at.
const INK = { stroke: "var(--color-slate)", strokeWidth: 1, vectorEffect: "non-scaling-stroke" } as const;
const cloth = (setup: TableSetup) => ({ fill: setup.cloth || CLOTH, ...INK });

const strokes = (parts: Stroke[], fill: string) =>
  parts.map((part, i) => <path key={i} d={part.d} {...INK} {...(part.detail ? { fill: "none", strokeOpacity: 0.45 } : { fill })} />);

export interface Editing {
  selected: string | null;
  onSelect: (id: string) => void;
  /** Where a thing was dragged or nudged to, as stored. */
  onMove: (id: string, x: number, y: number) => void;
  onRemove: (id: string) => void;
}

const snap = (n: number) => Math.round(n * 2) / 2;
const tenth = (n: number) => Math.round(n * 10) / 10;
const NUDGE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * One thing that can be picked up and moved. `flip` is -1 at a place, where a
 * thing's `y` is measured away from the diner, so up the page; `turn` is how
 * far that place is turned.
 */
function Movable({ item, flip, turn = 0, editing, focusable }: { item: SetupItem; flip: 1 | -1; turn?: number; editing: Editing; focusable: boolean }) {
  const [drag, setDrag] = useState<{ x: number; y: number; fromX: number; fromY: number } | null>(null);
  const x = drag ? drag.x : item.x;
  const y = drag ? drag.y : item.y;

  // The pointer in the frame the thing sits in, whatever way that frame is turned.
  const local = (e: PointerEvent<SVGGElement>) => {
    const frame = (e.currentTarget.parentNode as SVGGElement).getScreenCTM()!.inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(frame);
  };
  const down = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    // Picking another thing swaps the panel, so a size still being typed there is saved first.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    editing.onSelect(item.id);
    const at = local(e);
    setDrag({ x: item.x, y: item.y, fromX: at.x, fromY: at.y });
  };
  const move = (e: PointerEvent<SVGGElement>) => {
    if (!drag) return;
    const at = local(e);
    setDrag({ ...drag, x: snap(item.x + at.x - drag.fromX), y: snap(item.y + flip * (at.y - drag.fromY)) });
  };
  const up = () => {
    if (drag && (drag.x !== item.x || drag.y !== item.y)) editing.onMove(item.id, drag.x, drag.y);
    setDrag(null);
  };
  const key = (e: KeyboardEvent) => {
    const by = NUDGE[e.key];
    if (by) {
      // An arrow moves the way it points on screen, whichever way this chair faces.
      const angle = (turn * Math.PI) / 180;
      const across = by[0] * Math.cos(angle) + by[1] * Math.sin(angle);
      const down = by[1] * Math.cos(angle) - by[0] * Math.sin(angle);
      editing.onMove(item.id, tenth(item.x + across), tenth(item.y + flip * down));
    }
    else if (e.key === "Delete" || e.key === "Backspace") editing.onRemove(item.id);
    else return;
    e.preventDefault();
  };

  return (
    <g
      transform={`translate(${x} ${flip * y})`}
      // One copy of each thing is tabbed to and read out. The others are its twins, and take the arrow keys once clicked.
      {...(focusable ? { tabIndex: 0, role: "button", "aria-label": item.name, "aria-pressed": editing.selected === item.id } : { tabIndex: -1, "aria-hidden": true })}
      onKeyDown={key}
      onFocus={() => editing.onSelect(item.id)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      // The box round the picked thing is the focus ring: focusing picks it.
      className="cursor-grab touch-none outline-none"
    >
      <g transform={`rotate(${item.turn})`}>
        {strokes(itemStrokes(item), item.colour || KINDS[item.kind].colour)}
        {editing.selected === item.id ? <rect data-picked x={-item.width / 2 - 1.5} y={-item.height / 2 - 1.5} width={item.width + 3} height={item.height + 3} fill="none" stroke="var(--color-charcoal)" strokeWidth={2} vectorEffect="non-scaling-stroke" /> : null}
      </g>
    </g>
  );
}

const chair = strokes(CHAIR, "var(--color-stone)");
/** One thing where it stands, to look at. `order` is its turn to be put down, where the table lays itself. */
const still = (item: SetupItem, flip: 1 | -1, order?: number) => (
  <g key={item.id} transform={`translate(${item.x} ${flip * item.y}) rotate(${item.turn})`}>
    <g {...(order === undefined ? {} : { className: "put-down", style: { "--i": order } as CSSProperties })}>{strokes(itemStrokes(item), item.colour || KINDS[item.kind].colour)}</g>
  </g>
);

const frame = (place: PlaceAt) => `translate(${place.x} ${place.y}) rotate(${place.turn})`;

/** A whole table as it will be laid: chairs, the same place at each, and what stands in the middle. With no `editing` it is a picture, and `laying` puts its things down one kind at a time. */
export function WholeTable({ table, setup, editing, laying }: { table: TableShape; setup: TableSetup; editing?: Editing; laying?: boolean }) {
  const places = placesAround(table);
  const view = tableBounds(table);
  return (
    <svg viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} role={editing ? "group" : "img"} aria-label={`${setup.name}: the whole table`} className="h-full w-full">
      {places.map((place, i) => <g key={i} transform={frame(place)}>{chair}</g>)}
      <path d={tablePath(table)} {...cloth(setup)} />
      {setup.middle.map((item, n) => !editing ? still(item, 1, laying ? setup.place.length + n : undefined) : <Movable key={item.id} item={item} flip={1} editing={editing} focusable />)}
      {places.map((place, i) => (
        <g key={i} transform={frame(place)}>
          {setup.place.map((item, n) => !editing ? still(item, -1, laying ? n + i / places.length : undefined) : <Movable key={item.id} item={item} flip={-1} turn={place.turn} editing={editing} focusable={i === 0} />)}
        </g>
      ))}
    </svg>
  );
}

/** One place, close up: the table's edge along the bottom and the chair behind it. */
export function OnePlace({ setup, editing }: { setup: TableSetup; editing: Editing }) {
  return (
    <svg viewBox="-35.5 -55.5 71 102" role="group" aria-label={`${setup.name}: one place`} className="h-full w-full">
      <rect x={-35} y={-55} width={70} height={55} {...cloth(setup)} />
      {chair}
      {setup.place.map((item) => <Movable key={item.id} item={item} flip={-1} editing={editing} focusable />)}
    </svg>
  );
}
