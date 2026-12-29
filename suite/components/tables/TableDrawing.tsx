"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { TableGeometry } from "@/apps/seating/utils/seatPositions";
import { KINDS } from "@/lib/tables/kinds";
import { placesAround, type PlaceAt } from "@/lib/tables/places";
import type { SetupItem, TableSetup } from "@/lib/model/types";

/** Table drawings are in centimetres: pass `getTableGeometry` real sizes and a scale of 1. */

// Lines keep one weight however close the drawing is looked at.
const INK = { stroke: "var(--color-slate)", strokeWidth: 1, vectorEffect: "non-scaling-stroke" } as const;
const CLOTH = { fill: "#f6efe0", ...INK };

/** One thing seen from above, centred on 0,0 with its far end up. */
function Shape({ item }: { item: SetupItem }) {
  const { width: w, height: h, kind } = item;
  const paint = { fill: item.colour || KINDS[kind].colour, ...INK };
  const detail = { fill: "none", ...INK, strokeOpacity: 0.45 };
  const l = -w / 2;
  const t = -h / 2;
  switch (kind) {
    case "plate":
    case "side-plate":
    case "cup":
    case "turntable":
      return <><ellipse rx={w / 2} ry={h / 2} {...paint} /><ellipse rx={w / 3} ry={h / 3} {...detail} /></>;
    case "glass":
    case "candle":
      return <><ellipse rx={w / 2} ry={h / 2} {...paint} /><ellipse rx={w / 6} ry={h / 6} {...detail} /></>;
    case "flowers":
      return (
        <>
          {[0, 60, 120, 180, 240, 300].map((turn) => <ellipse key={turn} cy={-h / 4} rx={w / 5} ry={h / 4} transform={`rotate(${turn})`} {...paint} />)}
          <ellipse rx={w / 7} ry={h / 7} {...paint} />
        </>
      );
    case "platter":
      return <><ellipse rx={w / 2} ry={h / 2} {...paint} /><ellipse rx={w / 2.4} ry={h / 2.6} {...detail} /></>;
    case "fork":
      return (
        <path
          d={`M ${l} ${t} V ${t + h * 0.25} Q ${l} ${t + h * 0.34} ${-w * 0.16} ${t + h * 0.36} L ${-w * 0.2} ${-t} H ${w * 0.2} L ${w * 0.16} ${t + h * 0.36} Q ${-l} ${t + h * 0.34} ${-l} ${t + h * 0.25} V ${t} H ${w * 0.3} V ${t + h * 0.18} H ${w * 0.1} V ${t} H ${-w * 0.1} V ${t + h * 0.18} H ${-w * 0.3} V ${t} Z`}
          {...paint}
        />
      );
    case "knife":
      // The blade faces the plate, so the curve is on the left.
      return <path d={`M ${-l} ${t} Q ${l} ${t + h * 0.08} ${l} ${t + h * 0.5} H ${-w * 0.1} V ${-t} H ${-l} Z`} {...paint} />;
    case "spoon":
      return <><rect x={-w * 0.14} y={t + h * 0.3} width={w * 0.28} height={h * 0.7} {...paint} /><ellipse cy={t + h * 0.18} rx={w / 2} ry={h * 0.18} {...paint} /></>;
    case "napkin":
      return <><rect x={l} y={t} width={w} height={h} {...paint} /><line x1={l + w * 0.3} x2={l + w * 0.3} y1={t} y2={-t} {...detail} /></>;
    default:
      return <rect x={l} y={t} width={w} height={h} rx={Math.min(w, h) / 8} {...paint} />;
  }
}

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
        <Shape item={item} />
        {editing.selected === item.id ? <rect x={-item.width / 2 - 1.5} y={-item.height / 2 - 1.5} width={item.width + 3} height={item.height + 3} fill="none" stroke="var(--color-charcoal)" strokeWidth={2} vectorEffect="non-scaling-stroke" /> : null}
      </g>
    </g>
  );
}

/** The chair at a place, in the place's own frame: behind the edge, its back furthest out. */
function Chair() {
  const paint = { fill: "var(--color-stone)", ...INK };
  return <><rect x={-21} y={3} width={42} height={38} rx={6} {...paint} /><rect x={-22} y={38} width={44} height={6} rx={3} {...paint} /></>;
}

const frame = (place: PlaceAt) => `translate(${place.x} ${place.y}) rotate(${place.turn})`;

/** A whole table as it will be laid: chairs, the same place at each, and what stands in the middle. */
export function WholeTable({ table, setup, editing }: { table: TableGeometry; setup: TableSetup; editing: Editing }) {
  const places = placesAround(table);
  const halfW = table.width / 2 + 55;
  const halfH = (table.shape === "half-circle" ? table.radius : table.height / 2) + 55;
  const midY = table.shape === "half-circle" ? (table.cy ?? 0) - table.radius / 2 : 0;
  const { radius: r, cy = 0 } = table;
  return (
    <svg viewBox={`${-halfW} ${midY - halfH} ${halfW * 2} ${halfH * 2}`} role="group" aria-label={`${setup.name}: the whole table`} className="h-full w-full">
      {places.map((place, i) => <g key={i} transform={frame(place)}><Chair /></g>)}
      {table.shape === "circle" ? <circle r={r} {...CLOTH} /> : null}
      {table.shape === "half-circle" ? <path d={`M ${-r} ${cy} A ${r} ${r} 0 0 1 ${r} ${cy} Z`} {...CLOTH} /> : null}
      {table.shape === "rect" ? <rect x={-table.width / 2} y={-table.height / 2} width={table.width} height={table.height} rx={table.rounded ? 12 : 2} {...CLOTH} /> : null}
      {setup.middle.map((item) => <Movable key={item.id} item={item} flip={1} editing={editing} focusable />)}
      {places.map((place, i) => (
        <g key={i} transform={frame(place)}>
          {setup.place.map((item) => <Movable key={item.id} item={item} flip={-1} turn={place.turn} editing={editing} focusable={i === 0} />)}
        </g>
      ))}
    </svg>
  );
}

/** One place, close up: the table's edge along the bottom and the chair behind it. */
export function OnePlace({ setup, editing }: { setup: TableSetup; editing: Editing }) {
  return (
    <svg viewBox="-35.5 -55.5 71 102" role="group" aria-label={`${setup.name}: one place`} className="h-full w-full">
      <rect x={-35} y={-55} width={70} height={55} {...CLOTH} />
      <Chair />
      {setup.place.map((item) => <Movable key={item.id} item={item} flip={-1} editing={editing} focusable />)}
    </svg>
  );
}
