import type { WallElement } from "@/apps/seating/store/types";
import type { Space } from "@/lib/model/types";

export type Wall = { wallIndex: number; x1: number; y1: number; x2: number; y2: number };

/** Wall segments for a space (each with wallIndex + absolute canvas coords). */
export function getWallSegments(sp: Space): Wall[] {
  if (sp.shape === 'polygon') {
    return sp.vertices.map((v, i) => {
      const nxt = sp.vertices[(i + 1) % sp.vertices.length]
      return { wallIndex: i, x1: sp.x + v.x, y1: sp.y + v.y, x2: sp.x + nxt.x, y2: sp.y + nxt.y }
    })
  }
  return [
    { wallIndex: 0, x1: sp.x, y1: sp.y, x2: sp.x + sp.width, y2: sp.y },
    { wallIndex: 1, x1: sp.x + sp.width, y1: sp.y, x2: sp.x + sp.width, y2: sp.y + sp.height },
    { wallIndex: 2, x1: sp.x + sp.width, y1: sp.y + sp.height, x2: sp.x, y2: sp.y + sp.height },
    { wallIndex: 3, x1: sp.x, y1: sp.y + sp.height, x2: sp.x, y2: sp.y },
  ]
}

/** Where a door or opening breaks its wall. Null on a wall with no length. */
export function wallCut(we: WallElement, seg: Wall, ppu: number) {
  const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
  if (!len) return null;
  const ux = (seg.x2 - seg.x1) / len;
  const uy = (seg.y2 - seg.y1) / len;
  const cx = seg.x1 + we.position * (seg.x2 - seg.x1);
  const cy = seg.y1 + we.position * (seg.y2 - seg.y1);
  const half = (we.widthUnits * ppu) / 2;
  return {
    ux,
    uy,
    cx,
    cy,
    half,
    angleDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
    jambA: { x: cx - half * ux, y: cy - half * uy },
    jambB: { x: cx + half * ux, y: cy + half * uy },
  };
}

/** The door as an SVG path: the leaf standing open and the arc it swings. */
export function doorPath(we: WallElement, seg: Wall, ppu: number) {
  const cut = wallCut(we, seg, ppu)
  if (!cut) return ''
  const { ux, uy, half, jambA, jambB } = cut
  const hinge = we.swingSide === 'left' ? jambA : jambB
  const free = we.swingSide === 'left' ? jambB : jambA

  // Inward normal: 90° CW rotation of wall direction (-uy, ux).
  const normalDir = we.swingInward ? 1 : -1
  const doorLen = half * 2
  const openPos = { x: hinge.x + doorLen * -uy * normalDir, y: hinge.y + doorLen * ux * normalDir }

  // Sweep flag via cross product of (free-hinge) × (openPos-hinge).
  const fhx = free.x - hinge.x, fhy = free.y - hinge.y
  const ohx = openPos.x - hinge.x, ohy = openPos.y - hinge.y
  const sweep = fhx * ohy - fhy * ohx > 0 ? 1 : 0

  const r = (n: number) => Math.round(n * 10) / 10
  return (
    `M ${r(hinge.x)} ${r(hinge.y)} L ${r(openPos.x)} ${r(openPos.y)} ` +
    `M ${r(free.x)} ${r(free.y)} A ${r(doorLen)} ${r(doorLen)} 0 0 ${sweep} ${r(openPos.x)} ${r(openPos.y)}`
  )
}
