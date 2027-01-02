/**
 * Name-grid layout for 'table' seat mode.
 *
 * In 'table' mode we render a grid of name boxes *inside* the table shape — one
 * box per seated guest, plus an empty box per open seat — so it's easy to see
 * who's roughly assigned to each table at a glance.
 *
 * Text is rendered at the seat-level font (var(--text-xs) = 11px, semibold) and
 * is NOT scaled, so it always matches the seats. To fit as much of each name as
 * possible at that fixed size, the layout picks the FEWEST columns — hence the
 * WIDEST boxes — whose rows still fit the table interior, and reports how many
 * characters/lines fit per box. TableGuestBox then shows the richest label that
 * fits (full name → "First L." → first name → initials), wrapping if there's
 * room. The grid always stays within the table shape.
 *
 * Kept separate from seatPositions.js (footprint geometry) so it has no
 * dependency on the seat-placement maths and can evolve independently.
 */
import type { TableGeometry } from './seatPositions'

interface TableGridLayout {
  cols: number
  rows: number
  gap: number
  hasHeader: boolean
  width: number
  height: number
  offsetY: number
  charsPerLine: number
  maxLines: number
  fontPx: number
}

const MARGIN = 8 // inset from the table edge so boxes never touch the border
const GAP = 3 // gap between boxes (px) — small so the grid fills tight shapes
const HEADER_H = 16 // "seated/capacity" header row height (px)
const MIN_INTERIOR = 22 // below this the grid is dropped in favour of a count

// Text metrics: the seat-level font (var(--text-xs)); small tables step it down toward FONT_FLOOR_PX so initials still fit; below that the
// grid is dropped for a count.
const GRID_FONT_PX = 11
const FONT_FLOOR_PX = 8
const LINE_H = 1.15 // line-height multiple
const CHAR_W = 0.56 // average glyph width as a fraction of the font size
const BOX_PAD_X = 2 // inner horizontal padding per side (px)
const BOX_PAD_Y = 1 // inner vertical padding per side (px)
const BORDER = 1 // box border width (px)
const MAX_LINES = 2 // wrap a name across at most this many lines
const TARGET_BOX_W = 84 // preferred box width (px) — wide enough for most names

const minRowHAt = (fontPx: number) => Math.ceil(fontPx * LINE_H) + 2 * BOX_PAD_Y + 2 * BORDER + 2

/**
 * The largest axis-aligned rectangle that fits inside a table shape, inset by a
 * small margin, plus a vertical offset from the shape centre (non-zero only for
 * half-circles, whose fillable area hugs the flat bottom edge, and curved tables).
 */
export function getTableInterior(geom: TableGeometry | null | undefined): { width: number; height: number; offsetY: number } {
  if (!geom) return { width: 0, height: 0, offsetY: 0 }
  if (geom.shape === 'circle') {
    // Inscribed square: side = r·√2.
    const side = geom.radius * Math.SQRT2 - 2 * MARGIN
    return { width: Math.max(0, side), height: Math.max(0, side), offsetY: 0 }
  }
  if (geom.shape === 'oval') {
    // The largest rectangle in an ellipse: each side √2 of its half-axis.
    return { width: Math.max(0, geom.width / Math.SQRT2 - 2 * MARGIN), height: Math.max(0, geom.height / Math.SQRT2 - 2 * MARGIN), offsetY: 0 }
  }
  if (geom.shape === 'arc') {
    // A box across the middle of the band: its top corners under the outer edge.
    const inner = geom.inner ?? 0
    const height = (geom.radius - inner) * 0.6
    const low = inner + (geom.radius - inner - height) / 2
    const width = 2 * Math.sqrt(Math.max(0, geom.radius ** 2 - (low + height) ** 2)) - 2 * MARGIN
    return { width: Math.max(0, width), height, offsetY: (geom.cy ?? 0) - low - height / 2 }
  }
  if (geom.shape === 'half-circle') {
    // Max rectangle in a semicircle (flat side down): w = r·√2, h = r/√2,
    // sitting on the diameter. The shape's flat edge is at y = +r/2.
    const w = geom.radius * Math.SQRT2 - 2 * MARGIN
    const h = geom.radius / Math.SQRT2 - 2 * MARGIN
    const bottom = geom.radius / 2 - MARGIN
    const offsetY = bottom - Math.max(0, h) / 2
    return { width: Math.max(0, w), height: Math.max(0, h), offsetY }
  }
  // rect
  return {
    width: Math.max(0, geom.width - 2 * MARGIN),
    height: Math.max(0, geom.height - 2 * MARGIN),
    offsetY: 0,
  }
}

/**
 * Lay out the name grid so it fills the table interior. Tries the seat font
 * first, then smaller ones, and takes the first where a box holds at least two
 * characters (a pair of initials). Returns null when none does or the interior
 * is too small (caller shows a plain count instead).
 */
export function getTableGridLayout(table: { capacity: number }, geom: TableGeometry): TableGridLayout | null {
  const interior = getTableInterior(geom)
  if (interior.width < MIN_INTERIOR || interior.height < MIN_INTERIOR) return null
  for (let fontPx = GRID_FONT_PX; fontPx >= FONT_FLOOR_PX; fontPx--) {
    const layout = layoutAt(Math.max(1, table.capacity || 1), interior, fontPx)
    if (layout.charsPerLine >= 2) return layout
  }
  return null
}

function layoutAt(cap: number, interior: ReturnType<typeof getTableInterior>, fontPx: number): TableGridLayout {
  const hasHeader = interior.height >= 64
  const availH = interior.height - (hasHeader ? HEADER_H + GAP : 0)

  // Fill the shape with boxes around a comfortable target width (so wide tables
  // get several columns rather than one giant one), but never use more rows than
  // fit vertically — `minCols` guarantees every row has room at this font.
  const maxRows = Math.max(1, Math.floor((availH + GAP) / (minRowHAt(fontPx) + GAP)))
  const minCols = Math.max(1, Math.ceil(cap / maxRows))
  const colsByWidth = Math.max(1, Math.round(interior.width / TARGET_BOX_W))
  const cols = Math.min(cap, Math.max(minCols, colsByWidth))
  const rows = Math.ceil(cap / cols)

  const boxW = (interior.width - (cols - 1) * GAP) / cols
  const boxH = (availH - (rows - 1) * GAP) / rows

  const innerW = Math.max(0, boxW - 2 * BOX_PAD_X - 2 * BORDER)
  const innerH = Math.max(0, boxH - 2 * BOX_PAD_Y - 2 * BORDER)
  const charsPerLine = Math.max(0, Math.floor(innerW / (fontPx * CHAR_W)))
  const maxLines = Math.max(1, Math.min(MAX_LINES, Math.floor(innerH / (fontPx * LINE_H))))

  return {
    cols,
    rows,
    gap: GAP,
    hasHeader,
    width: interior.width,
    height: interior.height,
    offsetY: interior.offsetY,
    charsPerLine,
    maxLines,
    fontPx,
  }
}
