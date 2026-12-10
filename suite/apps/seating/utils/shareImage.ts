import { layoutFloorPlan, tableOutline } from './floorPlanSvg'
import { SEAT_RADIUS } from './seatPositions'

type Layout = ReturnType<typeof layoutFloorPlan>

/**
 * What a shared picture says about guests. Tables only is the default: no
 * name, and not even the table's own label, since a table can be named after
 * the people at it.
 */
export type SharePrivacy = 'tables' | 'initials' | 'names'

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => [...word][0]!.toUpperCase())
    .join('')

const FOOTER = 48

/** The seating plan as a standalone SVG: the room, the tables, and a small Knotwork mark. */
export function shareSvg(plan: Parameters<typeof layoutFloorPlan>[0], privacy: SharePrivacy): string {
  const layout: Layout = layoutFloorPlan(plan)
  const named = privacy !== 'tables'
  const nameOf = (fullName: string) => (privacy === 'initials' ? initials(fullName) : fullName)

  const spaces = layout.spaces.map((sp) =>
    sp.shape === 'polygon'
      ? `<polygon points="${sp.vertices.map((v) => `${sp.x + v.x},${sp.y + v.y}`).join(' ')}" fill="${escape(sp.backgroundColour)}" stroke="#a8a29e" stroke-width="2"/>`
      : `<rect x="${sp.x}" y="${sp.y}" width="${sp.width}" height="${sp.height}" fill="${escape(sp.backgroundColour)}" stroke="#a8a29e" stroke-width="2"/>`,
  )

  const tables = layout.geoms.map(({ t, g }, i) => {
    const label = named ? t.label : `Table ${i + 1}`
    const filled = (t.assignedGuestIds || []).length
    return (
      `<g transform="translate(${t.x} ${t.y}) rotate(${t.rotation || 0})"><path d="${tableOutline(g).pathD}" fill="#fff" stroke="#57534e" stroke-width="2"/></g>` +
      `<text x="${t.x}" y="${t.y}" text-anchor="middle" font-size="16" fill="#1c1917">${escape(label)}</text>` +
      `<text x="${t.x}" y="${t.y + 18}" text-anchor="middle" font-size="12" fill="#78716c">${filled} of ${g.seats.length}</text>`
    )
  })

  const seats = layout.seats.map((seat) => {
    const dot = `<circle cx="${seat.x}" cy="${seat.y}" r="${SEAT_RADIUS * 0.6}" fill="${seat.guest ? '#849e86' : '#fff'}" stroke="#57534e" stroke-width="1.5"/>`
    if (!named || !seat.guest) return dot
    // shortcut: names are not kept clear of each other, so a crowded table overlaps; upgrade if couples ask.
    const x = seat.x + seat.nx * (SEAT_RADIUS + 4)
    const y = seat.y + seat.ny * (SEAT_RADIUS + 4) + 4
    const anchor = seat.nx > 0.3 ? 'start' : seat.nx < -0.3 ? 'end' : 'middle'
    return `${dot}<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="11" fill="#1c1917">${escape(nameOf(seat.guest.fullName))}</text>`
  })

  const { minX, minY, width, height } = layout
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height + FOOTER}" width="${width}" height="${height + FOOTER}" font-family="Georgia, serif">` +
    `<rect x="${minX}" y="${minY}" width="${width}" height="${height + FOOTER}" fill="#fdfbf7"/>` +
    [...spaces, ...tables, ...seats].join('') +
    `<text x="${minX + width - 16}" y="${minY + height + FOOTER - 18}" text-anchor="end" font-size="18" fill="#57534e">Made with Knotwork</text>` +
    `</svg>`
  )
}

/** Draws the SVG on a canvas, 1600 pixels wide, and returns it as a PNG. */
export async function svgToPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = Math.round((1600 * image.naturalHeight) / image.naturalWidth)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
