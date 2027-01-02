import type { PerSideSeats } from '../store/types'
import { SEAT_OFFSET, SEAT_RADIUS } from './seatPositions'

/** Arrangements made of ordinary trestles, with no chairs where two of them join. */
export const LAYOUTS = ['Long row', "King's table", 'U shape', 'E shape', 'T shape', 'Hollow square', 'Herringbone'] as const
export type LayoutName = (typeof LAYOUTS)[number]

export interface LayoutPiece {
  x: number
  y: number
  rotation: number
  perSideSeats: PerSideSeats
}

/**
 * Where each trestle goes, from the middle of the arrangement. `l` and `d` are a trestle's length
 * and depth as drawn, both even, and `chair` a chair's width. A trestle turned 90 has its top to the right and its right end down.
 */
export function layoutPieces(name: LayoutName, l: number, d: number, chair: number): LayoutPiece[] {
  chair = Math.max(chair, 2 * SEAT_RADIUS) // never drawn smaller than its slot
  // On a small-scale plan a chair at an end would draw the trestle deeper than its neighbours.
  const end = d >= 54 ? 1 : 0
  const piece = (x: number, y: number, rotation: number, top: number, bottom: number, left = 0, right = 0): LayoutPiece => ({
    x,
    y,
    rotation,
    perSideSeats: { top: top * 3, bottom: bottom * 3, left: left * end, right: right * end },
  })
  /** `n` trestles end to end, centred, with a chair at each far end. */
  const row = (n: number, y: number, top: number, bottom: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => piece((i - (n - 1) / 2) * l, y, 0, top, bottom(i), i === 0 ? 1 : 0, i === n - 1 ? 1 : 0))
  /** Where a head table sits, so that it and its legs are centred together. */
  const head = -l
  /** Two trestles running down from under the head table. */
  const leg = (x: number, left: number, right: number) => [0, 1].map((k) => piece(x, head + d / 2 + l / 2 + k * l, 90, right, left, 0, k))

  switch (name) {
    case 'Long row':
      return row(3, 0, 1, () => 1)
    case "King's table":
      return [...row(3, -d / 2, 1, () => 0), ...row(3, d / 2, 0, () => 1)]
    case 'U shape':
      return [...row(3, head, 1, () => 0), ...leg(-(1.5 * l - d / 2), 1, 1), ...leg(1.5 * l - d / 2, 1, 1)]
    case 'E shape':
      return [...row(4, head, 1, () => 0), ...[-(2 * l - d / 2), 0, 2 * l - d / 2].flatMap((x) => leg(x, 1, 1))]
    case 'T shape': {
      const across = row(3, head, 1, (i) => (i === 1 ? 0 : 1))
      // Big chairs under the wings would meet the leg's first chairs, so a wing seats one fewer there.
      if (Math.hypot((2 * l) / 3 - d / 2 - SEAT_OFFSET, l / 6 - SEAT_OFFSET) < chair) for (const wing of [across[0], across[2]]) wing.perSideSeats.bottom = 2
      return [...across, ...leg(0, 1, 1)]
    }
    case 'Hollow square':
      return [
        ...row(3, -(l + d / 2), 1, () => 0),
        ...row(3, l + d / 2, 0, () => 1),
        ...[-l / 2, l / 2].flatMap((y) => [piece(-(1.5 * l - d / 2), y, 90, 0, 1), piece(1.5 * l - d / 2, y, 90, 1, 0)]),
      ]
    case 'Herringbone': {
      // Far enough apart, across the slant, for the chairs of two neighbours to pass.
      // Two rows of chairs, each SEAT_OFFSET out from its table.
      const pitch = Math.ceil((d + 2 * SEAT_OFFSET + chair + 2) * Math.SQRT2)
      return [-pitch, 0, pitch].flatMap((y) => [piece(-l, y, 45, 1, 1), piece(l, y, 315, 1, 1)])
    }
  }
}
