import type { SetupItem } from "@/lib/model/types";

/**
 * What a table and the things on it look like from above, as SVG paths in
 * centimetres: the page and the venue's PDF both draw these, so they match.
 */
export interface Stroke {
  d: string;
  /** A line inside the thing, drawn faint and not filled. */
  detail?: boolean;
}

/** A table's outline and seats, as Seating works them out (`getTableGeometry`), in any one unit. */
export interface TableShape {
  shape: "circle" | "oval" | "rect" | "half-circle" | "arc";
  width: number;
  height: number;
  radius: number;
  /** A curved table's inside edge, from the same centre as `radius`. */
  inner?: number;
  cy?: number;
  rounded?: boolean;
  seats: { x: number; y: number }[];
}

const oval = (rx: number, ry: number, cy = 0) => `M ${-rx} ${cy} A ${rx} ${ry} 0 1 0 ${rx} ${cy} A ${rx} ${ry} 0 1 0 ${-rx} ${cy} Z`;
const box = (x: number, y: number, w: number, h: number, r = 0) =>
  r === 0
    ? `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`
    : `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;

/** A curved table is a quarter of a ring, curving up. */
export const ARC = { from: -Math.PI * (3 / 4), sweep: Math.PI / 2 };

/** Points along one edge of a curved table, left to right. */
export function arcPoints(radius: number, cy: number, count = 9) {
  return Array.from({ length: count }, (_, i) => {
    const a = ARC.from + (i / (count - 1)) * ARC.sweep;
    return { x: radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  });
}

/** A chair in its place's own frame: behind the edge, its back furthest out. */
export const CHAIR: Stroke[] = [{ d: box(-21, 3, 42, 38, 6) }, { d: box(-22, 38, 44, 6, 3) }];
/** From the table's edge to the back of a pulled-in chair. */
const CHAIR_DEPTH = 44;

export function tablePath({ shape, width, height, radius: r, inner = 0, cy = 0, rounded }: TableShape): string {
  if (shape === "arc") {
    const [outLeft, outRight] = arcPoints(r, cy, 2);
    const [inLeft, inRight] = arcPoints(inner, cy, 2);
    return `M ${outLeft!.x} ${outLeft!.y} A ${r} ${r} 0 0 1 ${outRight!.x} ${outRight!.y} L ${inRight!.x} ${inRight!.y} A ${inner} ${inner} 0 0 0 ${inLeft!.x} ${inLeft!.y} Z`;
  }
  if (shape === "circle") return oval(r, r);
  if (shape === "oval") return oval(width / 2, height / 2);
  if (shape === "half-circle") return `M ${-r} ${cy} A ${r} ${r} 0 0 1 ${r} ${cy} Z`;
  return box(-width / 2, -height / 2, width, height, rounded ? 12 : 2);
}

/** The box a table and its chairs fill, about the table's own centre. */
export function tableBounds({ shape, width, height, radius, cy = 0 }: TableShape) {
  const out = CHAIR_DEPTH + 4;
  const top = shape === "half-circle" ? cy - radius : -height / 2;
  const bottom = shape === "half-circle" ? cy : height / 2;
  return { x: -width / 2 - out, y: top - out, width: width + out * 2, height: bottom - top + out * 2 };
}

/** One thing, centred on 0,0 with its far end up. */
export function itemStrokes({ kind, width: w, height: h }: Pick<SetupItem, "kind" | "width" | "height">): Stroke[] {
  const l = -w / 2;
  const t = -h / 2;
  switch (kind) {
    case "plate":
    case "side-plate":
    case "cup":
    case "turntable":
      return [{ d: oval(w / 2, h / 2) }, { d: oval(w / 3, h / 3), detail: true }];
    case "glass":
    case "candle":
      return [{ d: oval(w / 2, h / 2) }, { d: oval(w / 6, h / 6), detail: true }];
    case "platter":
      return [{ d: oval(w / 2, h / 2) }, { d: oval(w / 2.4, h / 2.6), detail: true }];
    case "flowers":
      return [...[0, 1, 2, 3, 4, 5].map((i) => ({ d: petal(w, h, (i * Math.PI) / 3) })), { d: oval(w / 7, h / 7) }];
    case "fork":
      return [
        {
          d: `M ${l} ${t} V ${t + h * 0.25} Q ${l} ${t + h * 0.34} ${-w * 0.16} ${t + h * 0.36} L ${-w * 0.2} ${-t} H ${w * 0.2} L ${w * 0.16} ${t + h * 0.36} Q ${-l} ${t + h * 0.34} ${-l} ${t + h * 0.25} V ${t} H ${w * 0.3} V ${t + h * 0.18} H ${w * 0.1} V ${t} H ${-w * 0.1} V ${t + h * 0.18} H ${-w * 0.3} V ${t} Z`,
        },
      ];
    case "knife":
      // The blade faces the plate, so the curve is on the left.
      return [{ d: `M ${-l} ${t} Q ${l} ${t + h * 0.08} ${l} ${t + h * 0.5} H ${-w * 0.1} V ${-t} H ${-l} Z` }];
    case "spoon":
      return [{ d: box(-w * 0.14, t + h * 0.3, w * 0.28, h * 0.7) }, { d: oval(w / 2, h * 0.18, t + h * 0.18) }];
    case "napkin":
      return [{ d: box(l, t, w, h) }, { d: `M ${l + w * 0.3} ${t} V ${-t}`, detail: true }];
    default:
      return [{ d: box(l, t, w, h, Math.min(w, h) / 8) }];
  }
}

/** A petal from the middle outwards, `angle` round from the top. */
function petal(w: number, h: number, angle: number): string {
  const at = (out: number, side: number) => {
    const x = side * Math.cos(angle) + out * Math.sin(angle);
    const y = side * Math.sin(angle) - out * Math.cos(angle);
    return `${(x * w) / 2} ${(y * h) / 2}`;
  };
  return `M ${at(0, 0)} C ${at(0.3, 0.55)} ${at(1.05, 0.5)} ${at(1, 0)} C ${at(1.05, -0.5)} ${at(0.3, -0.55)} ${at(0, 0)} Z`;
}
