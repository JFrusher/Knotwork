"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getTableGeometry, DEFAULT_PPU, SEAT_OFFSET, SEAT_RADIUS } from "@/apps/seating/utils/seatPositions";
import { newTable } from "@/lib/model/factories";
import type { SharedGuest, ShareSnapshot, SharedTable } from "@/lib/share/snapshot";
import { doorPath, getWallSegments, wallCut } from "@/lib/seating/walls";
import { tablePath } from "@/lib/tables/shapes";
import { EYEBROW } from "@/components/ui/eyebrow";
import styles from "./GuestRoom.module.css";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FLY_MS = 900;
const PAD = 60;
/** Close enough that one table fills the frame, far enough to see its neighbours. */
const MIN_ZOOM_WIDTH = 440;

/**
 * The room, when the couple chose to publish it.
 *
 * Tables, chairs and the floor; never who is at them. When the guest has found
 * themselves the view flies to their table and marks their seat. A guest who
 * wants to know where somebody else sits can search for them by name like
 * anybody else.
 */
export function GuestRoom({
  snapshot,
  highlight,
  heading: Heading = "h2",
  zoomLabel = "Zoom to my table",
  sitting,
  label,
}: {
  snapshot: Pick<ShareSnapshot, "tables" | "room">;
  highlight: SharedGuest | null;
  heading?: "h2" | "h3";
  /** A helper is not zooming to their own table. */
  zoomLabel?: string;
  /** Which sitting this room is, where there is more than one. */
  sitting?: string;
  /** Names the landmark, where a page can show more than one room. */
  label?: string;
}) {
  const title = sitting ? `The room: ${sitting}` : "The room";
  const ppu = snapshot.room?.pixelsPerUnit || DEFAULT_PPU;
  const boxes = useMemo(
    () => (snapshot.tables ?? []).map((table) => ({ table, geometry: getTableGeometry(newTable({ ...table }), ppu) })),
    [snapshot.tables, ppu],
  );

  // An older link has no table id; its label was all it could say.
  const found = highlight?.table
    ? boxes.find(({ table }) => (highlight.tableId ? table.id === highlight.tableId : table.label === highlight.table))
    : undefined;
  // A link published before the room was carried has no chair layout: guessing one
  // draws seats the couple never made, so it gets tables only, and no seat pin.
  const chairs = Boolean(snapshot.room);
  const markSeat = snapshot.room?.markSeat === true;
  const animate = snapshot.room?.animate ?? true;
  const seatAt = found && markSeat && highlight?.seat ? found.geometry.seats[highlight.seat - 1] : undefined;

  const whole = useMemo(() => {
    const spaces = snapshot.room?.spaces ?? [];
    const xs: number[] = [];
    const ys: number[] = [];
    for (const { table, geometry } of boxes) {
      const r = Math.hypot(geometry.width, geometry.height) / 2 + SEAT_OFFSET + SEAT_RADIUS;
      xs.push(table.x - r, table.x + r);
      ys.push(table.y - r, table.y + r);
    }
    for (const sp of spaces) {
      if (sp.shape === "rect") {
        xs.push(sp.x, sp.x + sp.width);
        ys.push(sp.y, sp.y + sp.height);
      } else {
        for (const v of sp.vertices) {
          xs.push(sp.x + v.x);
          ys.push(sp.y + v.y);
        }
      }
    }
    // A door that opens outward swings past the walls.
    for (const wall of snapshot.room?.walls ?? []) {
      if (wall.type !== "door" || wall.swingInward) continue;
      const space = spaces.find((sp) => sp.id === wall.spaceId);
      const seg = space && getWallSegments(space)[wall.wallIndex];
      const cut = seg && wallCut(wall, seg, ppu);
      if (!cut) continue;
      xs.push(cut.cx - 2 * cut.half, cut.cx + 2 * cut.half);
      ys.push(cut.cy - 2 * cut.half, cut.cy + 2 * cut.half);
    }
    return { x: Math.min(...xs) - PAD, y: Math.min(...ys) - PAD, w: Math.max(...xs) - Math.min(...xs) + 2 * PAD, h: Math.max(...ys) - Math.min(...ys) + 2 * PAD };
  }, [boxes, snapshot.room, ppu]);

  // One frame shape for every view, so flying in does not shove the page down.
  const ratio = Math.min(2, Math.max(1.2, whole.w / whole.h));
  const fit = (b: Box): Box => {
    const w = Math.max(b.w, b.h * ratio);
    const h = w / ratio;
    return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
  };
  const overview = fit(whole);

  const key = found ? `${found.table.id}:${highlight?.seat ?? ""}` : null;
  const [overviewOf, setOverviewOf] = useState<string | null>(null);
  const zoomed = found && overviewOf !== key ? zoomOn(found.table, found.geometry) : null;

  const view = useCamera(zoomed ? fit(zoomed) : overview, animate);

  if (boxes.length === 0) return null;

  const description = found
    ? `${title}. ${found.table.label}${markSeat && highlight?.seat ? `, seat ${highlight.seat}` : ""} is highlighted.`
    : `${title}, with the tables labelled`;

  return (
    <section className="mt-12" aria-label={label ?? title}>
      <Heading className={`mb-3 text-center text-slate ${EYEBROW}`}>{title}</Heading>
      <div className="overflow-hidden rounded-lg border border-charcoal/10 bg-stone/60" style={{ aspectRatio: ratio }}>
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className={`block h-full w-full ${animate ? "" : styles.still}`} role="img" aria-label={description}>
          {snapshot.room?.spaces.map((sp) =>
            sp.shape === "rect" ? (
              <rect key={sp.id} x={sp.x} y={sp.y} width={sp.width} height={sp.height} rx={6} fill="var(--color-parchment)" stroke="var(--color-charcoal)" strokeOpacity={0.3} strokeWidth={2} />
            ) : (
              <polygon key={sp.id} points={sp.vertices.map((v) => `${sp.x + v.x},${sp.y + v.y}`).join(" ")} fill="var(--color-parchment)" stroke="var(--color-charcoal)" strokeOpacity={0.3} strokeWidth={2} strokeLinejoin="round" />
            ),
          )}
          {snapshot.room?.walls?.map((wall) => {
            const space = snapshot.room?.spaces.find((sp) => sp.id === wall.spaceId);
            const seg = space && getWallSegments(space)[wall.wallIndex];
            const cut = seg && wallCut(wall, seg, ppu);
            if (!cut) return null;
            const { ux, uy, cx, cy, half, angleDeg, jambA, jambB } = cut;
            return (
              <g key={wall.id} data-wall={wall.type}>
                {/* Paints the wall out where the way through is. */}
                <rect x={-half} y={-3} width={half * 2} height={6} fill="var(--color-parchment)" transform={`translate(${cx} ${cy}) rotate(${angleDeg})`} />
                <path
                  d={
                    wall.type === "door"
                      ? doorPath(wall, seg, ppu)
                      : [jambA, jambB].map((j) => `M ${j.x + uy * 6} ${j.y - ux * 6} L ${j.x - uy * 6} ${j.y + ux * 6}`).join(" ")
                  }
                  fill="none"
                  stroke="var(--color-charcoal)"
                  strokeOpacity={0.55}
                  strokeWidth={1.5}
                />
              </g>
            );
          })}
          {snapshot.room?.zones.map((z, i) => (
            <g key={i} fill="none" stroke="var(--color-charcoal)" strokeOpacity={0.25} strokeDasharray="6 5">
              <rect x={z.x} y={z.y} width={z.width} height={z.height} rx={4} />
              <text x={z.x + z.width / 2} y={z.y + z.height / 2} textAnchor="middle" fontSize={12} fill="var(--color-slate)" stroke="none" opacity={0.7}>
                {z.label}
              </text>
            </g>
          ))}
          {snapshot.room?.pillars?.map((pillar, i) => (
            <circle key={i} cx={pillar.x} cy={pillar.y} r={pillar.r} fill="var(--color-slate)" fillOpacity={0.35} stroke="var(--color-charcoal)" strokeOpacity={0.4} />
          ))}
          {boxes.map(({ table, geometry }) => (
            <TableShape
              key={table.id}
              table={table}
              geometry={geometry}
              state={!found ? "plain" : table.id === found.table.id ? "found" : "dim"}
              chairs={chairs}
              seat={table.id === found?.table.id ? (highlight?.seat ?? null) : null}
              seatAt={table.id === found?.table.id ? seatAt : undefined}
            />
          ))}
        </svg>
      </div>
      {found ? (
        <div className="mt-3 flex items-center justify-center gap-4 text-sm text-slate" aria-live="polite">
          <span>
            {found.table.label}
            {markSeat && highlight?.seat ? `, seat ${highlight.seat}` : ""}
          </span>
          <button type="button" className="underline underline-offset-2" onClick={() => setOverviewOf(overviewOf === key ? null : key)}>
            {overviewOf === key ? zoomLabel : "Show the whole room"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function zoomOn(table: SharedTable, geometry: ReturnType<typeof getTableGeometry>): Box {
  const r = Math.max(Math.hypot(geometry.width, geometry.height) / 2 + SEAT_OFFSET + SEAT_RADIUS + 70, MIN_ZOOM_WIDTH / 2);
  return { x: table.x - r, y: table.y - r, w: 2 * r, h: 2 * r };
}

function TableShape({
  table,
  geometry,
  state,
  chairs,
  seat,
  seatAt,
}: {
  table: SharedTable;
  geometry: ReturnType<typeof getTableGeometry>;
  state: "plain" | "dim" | "found";
  chairs: boolean;
  seat: number | null;
  seatAt: { x: number; y: number } | undefined;
}) {
  const isFound = state === "found";
  const outline = {
    fill: isFound ? "var(--color-gold)" : "var(--color-parchment)",
    fillOpacity: isFound ? 0.3 : 1,
    stroke: "var(--color-charcoal)",
    strokeOpacity: isFound ? 1 : 0.4,
    strokeWidth: isFound ? 2.5 : 1.25,
  };
  const shape = (extra: object) =>
    geometry.shape === "circle" ? (
      <circle r={geometry.radius} {...extra} />
    ) : geometry.shape === "oval" ? (
      <ellipse rx={geometry.width / 2} ry={geometry.height / 2} {...extra} />
    ) : geometry.shape === "arc" ? (
      <path d={tablePath(geometry)} {...extra} />
    ) : geometry.shape === "half-circle" ? (
      <path d={`M ${-geometry.radius} ${geometry.cy} A ${geometry.radius} ${geometry.radius} 0 0 1 ${geometry.radius} ${geometry.cy} Z`} {...extra} />
    ) : (
      <rect x={-geometry.width / 2} y={-geometry.height / 2} width={geometry.width} height={geometry.height} rx={geometry.rounded ? 12 : 3} {...extra} />
    );

  return (
    <g
      transform={`translate(${table.x} ${table.y}) rotate(${table.rotation})`}
      className={`${styles.table} ${state === "dim" ? styles.dim : ""} ${isFound ? styles.found : ""}`}
    >
      {chairs && geometry.seats.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={SEAT_RADIUS * 0.7} fill="var(--color-charcoal)" fillOpacity={isFound ? 0.2 : 0.12} />
      ))}
      {shape(outline)}
      {isFound ? shape({ className: styles.halo }) : null}
      <text textAnchor="middle" y={4} fontSize={13} fontWeight={isFound ? 600 : 400} fill="var(--color-charcoal)" transform={`rotate(${-table.rotation})`}>
        {table.label}
      </text>
      {seatAt ? (
        <g>
          <circle className={styles.ripple} cx={seatAt.x} cy={seatAt.y} r={SEAT_RADIUS} />
          <circle className={styles.ripple} cx={seatAt.x} cy={seatAt.y} r={SEAT_RADIUS} />
          <g className={styles.pin}>
            <circle cx={seatAt.x} cy={seatAt.y} r={SEAT_RADIUS} fill="var(--color-gold)" stroke="var(--color-charcoal)" strokeWidth={2} />
            <text transform={`translate(${seatAt.x} ${seatAt.y}) rotate(${-table.rotation})`} textAnchor="middle" y={4.5} fontSize={13} fontWeight={700} fill="var(--pin-ink, var(--color-charcoal))">
              {seat}
            </text>
          </g>
        </g>
      ) : null}
    </g>
  );
}

/** Eases the view to `target`; at once if the guest has asked their device for less motion. */
function useCamera(target: Box, animate: boolean): Box {
  const [view, setView] = useState(target);
  const current = useRef(target);
  const t = `${target.x}|${target.y}|${target.w}|${target.h}`;

  useEffect(() => {
    const to = { x: target.x, y: target.y, w: target.w, h: target.h };
    const set = (b: Box) => {
      current.current = b;
      setView(b);
    };
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(to);
      return;
    }
    const from = current.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / FLY_MS);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      set({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), w: lerp(from.w, to.w, e), h: lerp(from.h, to.h, e) });
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // `t` is the target's value; the object is new every render.
  }, [t, animate]); // eslint-disable-line react-hooks/exhaustive-deps

  return view;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
