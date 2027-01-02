import type { Designation, PerSideSeats } from '../store/types'

export type TableShape = 'circle' | 'oval' | 'rect' | 'half-circle' | 'arc'
export type SeatLayout = 'around' | 'perimeter' | 'even-sides' | 'long-sides' | 'one-side' | 'curved' | 'none'

export interface TableTypeDef {
  id: string
  label: string
  shape: TableShape
  seatLayout: SeatLayout
  defaultCapacity: number
  minCapacity: number
  maxCapacity: number
  baseRadius?: number
  width?: number
  height?: number
  rounded?: boolean
  distinctColour?: string
}

/**
 * The single source of truth for table types. Used by the palette (thumbnails),
 * TableNode (SVG rendering), seatPositions (seat geometry) and the store
 * (default capacity on create). All sizes are in unscaled canvas pixels.
 *
 * seatLayout values:
 *   around      — seats evenly distributed around a circle
 *   perimeter   — seats on all four sides of a rectangle
 *   even-sides  — the same number on each side (square)
 *   long-sides  — seats on the two long sides only
 *   one-side    — seats on a single long side (top table, facing guests)
 *   curved      — seats along the curved edge of a half-circle or a curved table
 *   none        — no individual seats shown (sweetheart)
 */
const TABLE_TYPES: Record<string, TableTypeDef> = {
  round: {
    id: 'round',
    label: 'Round',
    shape: 'circle',
    seatLayout: 'around',
    defaultCapacity: 8,
    minCapacity: 2,
    maxCapacity: 14,
    baseRadius: 52,
  },
  rect: {
    id: 'rect',
    label: 'Rectangle',
    shape: 'rect',
    seatLayout: 'perimeter',
    defaultCapacity: 10,
    minCapacity: 4,
    maxCapacity: 16,
    width: 150,
    height: 92,
  },
  banquet: {
    id: 'banquet',
    label: 'Banquet',
    shape: 'rect',
    seatLayout: 'long-sides',
    defaultCapacity: 16,
    minCapacity: 6,
    maxCapacity: 24,
    width: 260,
    height: 74,
  },
  'top-table': {
    id: 'top-table',
    label: 'Top Table',
    shape: 'rect',
    seatLayout: 'one-side',
    defaultCapacity: 12,
    minCapacity: 2,
    maxCapacity: 16,
    width: 280,
    height: 64,
  },
  sweetheart: {
    id: 'sweetheart',
    label: 'Sweetheart',
    shape: 'circle',
    seatLayout: 'none',
    defaultCapacity: 2,
    minCapacity: 2,
    maxCapacity: 2,
    baseRadius: 34,
  },
  cabaret: {
    id: 'cabaret',
    label: 'Cabaret',
    shape: 'half-circle',
    seatLayout: 'curved',
    defaultCapacity: 6,
    minCapacity: 3,
    maxCapacity: 9,
    baseRadius: 60,
  },
  kids: {
    id: 'kids',
    label: 'Kids',
    shape: 'rect',
    seatLayout: 'perimeter',
    rounded: true,
    distinctColour: '#C9A24B',
    defaultCapacity: 8,
    minCapacity: 4,
    maxCapacity: 12,
    width: 140,
    height: 88,
  },
  square: {
    id: 'square',
    label: 'Square',
    shape: 'rect',
    seatLayout: 'even-sides',
    defaultCapacity: 8,
    minCapacity: 4,
    maxCapacity: 12,
    width: 105,
    height: 105,
  },
  oval: {
    id: 'oval',
    label: 'Oval',
    shape: 'oval',
    seatLayout: 'around',
    defaultCapacity: 10,
    minCapacity: 6,
    maxCapacity: 16,
    width: 170,
    height: 110,
  },
  // Two turned against each other make an S; four make a ring.
  serpentine: {
    id: 'serpentine',
    label: 'Serpentine',
    shape: 'arc',
    seatLayout: 'curved',
    defaultCapacity: 4,
    minCapacity: 2,
    maxCapacity: 6,
  },
}

// Drawn everywhere, offered nowhere yet: an app without the drawing shows them as something else.
const NOT_YET = ['square', 'oval', 'serpentine']
export const TABLE_TYPE_LIST = Object.values(TABLE_TYPES).filter((def) => !NOT_YET.includes(def.id))

export const DESIGNATIONS: Array<{ id: Designation; label: string }> = [
  { id: null, label: 'None' },
  { id: 'top-table', label: 'Top table' },
  { id: 'vip', label: 'VIP' },
  { id: 'kids', label: 'Kids' },
  { id: 'band-bar', label: 'Band / Bar' },
]

export const getTableType = (type: string): TableTypeDef => TABLE_TYPES[type] || TABLE_TYPES.round

export const clampCapacity = (type: string, capacity: number): number => {
  const t = getTableType(type)
  return Math.max(t.minCapacity, Math.min(t.maxCapacity, Math.round(capacity || 0)))
}

// ── custom (per-side) rectangle tables ──────────────────────────────────────

const SIDES = ['top', 'right', 'bottom', 'left'] as const

/** Total seat count implied by a per-side seat distribution. */
export const seatCountFromPerSide = (perSide: Partial<PerSideSeats> | null | undefined): number =>
  SIDES.reduce((sum, side) => sum + Math.max(0, Math.round(perSide?.[side] || 0)), 0)

/** Coerce a per-side object into clean non-negative integers for all four edges. */
export const clampPerSide = (perSide: Partial<PerSideSeats> | null | undefined): PerSideSeats => {
  const out: PerSideSeats = { top: 0, right: 0, bottom: 0, left: 0 }
  SIDES.forEach((side) => {
    out[side] = Math.max(0, Math.min(40, Math.round(perSide?.[side] || 0)))
  })
  return out
}
