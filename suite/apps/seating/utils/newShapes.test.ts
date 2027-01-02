import { describe, expect, it } from 'vitest'
import { seatNormal, tableOutline } from './floorPlanSvg'
import { getTableInterior } from './tableGrid'
import { overlappingTables } from './tableOverlap'
import { DEFAULT_PPU, SEAT_OFFSET, SEAT_RADIUS, deriveSizeUnits, getTableGeometry, tableBox } from './seatPositions'
import { TABLE_TYPE_LIST } from './tableTypes'
import { placesAround } from '@/lib/tables/places'
import { tablePath } from '@/lib/tables/shapes'
import { venuePageSchema } from '@/lib/venues/page'

const oval = { type: 'oval', capacity: 10, x: 0, y: 0 }

describe('square and oval tables', () => {
  it('are not offered yet', () => {
    expect(TABLE_TYPE_LIST.map((def) => def.id)).not.toContain('oval')
    expect(TABLE_TYPE_LIST.map((def) => def.id)).not.toContain('square')
  })

  it('draws a square with two chairs a side', () => {
    const drawn = getTableGeometry({ type: 'square', capacity: 8 })
    expect(drawn.shape).toBe('rect')
    expect(drawn.width).toBe(drawn.height)
    expect(drawn.seats).toHaveLength(8)
  })

  it.each([6, 10, 16])('sits %i chairs outside an oval, clear of each other', (capacity) => {
    const drawn = getTableGeometry({ ...oval, capacity })
    expect(drawn.shape).toBe('oval')
    expect(drawn.seats).toHaveLength(capacity)
    drawn.seats.forEach((seat, i) => {
      expect(Math.hypot(seat.x / (drawn.width / 2), seat.y / (drawn.height / 2))).toBeGreaterThan(1)
      for (const other of drawn.seats.slice(i + 1)) expect(Math.hypot(seat.x - other.x, seat.y - other.y)).toBeGreaterThan(SEAT_RADIUS * 2)
    })
  })

  it('grows an oval that is too small for its chairs', () => {
    const drawn = getTableGeometry({ ...oval, capacity: 16, sizeUnits: { shape: 'oval', width: 60, height: 40 } })
    expect(drawn.width).toBeGreaterThan(60 * DEFAULT_PPU)
    expect(drawn.width / drawn.height).toBeCloseTo(1.5)
  })

  it('keeps an oval an oval everywhere it is drawn', () => {
    expect(deriveSizeUnits(oval)).toMatchObject({ shape: 'oval' })
    const drawn = getTableGeometry(oval)
    const arc = `A ${drawn.width / 2} ${drawn.height / 2}`
    expect(tableOutline(drawn).pathD).toContain(arc)
    expect(tablePath(drawn)).toContain(arc)
    for (const place of placesAround(drawn)) expect(Math.hypot(place.x / (drawn.width / 2), place.y / (drawn.height / 2))).toBeCloseTo(1)
    const turned = tableBox({ ...oval, rotation: 90 }, DEFAULT_PPU)
    expect([turned.hw, turned.hh]).toEqual([expect.closeTo(drawn.height / 2), expect.closeTo(drawn.width / 2)])
  })

  it('can be published on a venue page layout', () => {
    const tables = { t: { id: 't', type: 'oval', sizeUnits: { shape: 'oval', width: 240, height: 150 } } }
    const read = venuePageSchema.shape.layouts.parse([{ name: 'Barn', room: { tables } }])
    expect(read[0]!.room.tables.t!.sizeUnits).toEqual({ shape: 'oval', width: 240, height: 150 })
  })

  it.each([4, 5, 9, 10, 12])('stays square with %i chairs', (capacity) => {
    const drawn = getTableGeometry({ type: 'square', capacity })
    expect(drawn.width).toBe(drawn.height)
    expect(drawn.seats).toHaveLength(capacity)
  })

  it.each([oval, { ...oval, capacity: 12, sizeUnits: { shape: 'oval' as const, width: 420, height: 140 } }])('faces each oval chair and place straight off the edge', (table) => {
    const drawn = getTableGeometry(table)
    const places = placesAround(drawn)
    drawn.seats.forEach((seat, i) => {
      // The chair is SEAT_OFFSET straight out from its place.
      expect(Math.hypot(seat.x - places[i]!.x, seat.y - places[i]!.y)).toBeCloseTo(SEAT_OFFSET, 1)
      const out = seatNormal(seat, drawn)
      expect(seat.x - out.x * SEAT_OFFSET).toBeCloseTo(places[i]!.x, 1)
      expect(seat.y - out.y * SEAT_OFFSET).toBeCloseTo(places[i]!.y, 1)
    })
  })
})

const curved = { type: 'serpentine', capacity: 4, x: 0, y: 0 }

describe('serpentine tables', () => {
  it('are not offered yet', () => {
    expect(TABLE_TYPE_LIST.map((def) => def.id)).not.toContain('serpentine')
  })

  it('draws a quarter of a ring, 76 cm deep, with its chairs round the outside', () => {
    const drawn = getTableGeometry(curved)
    expect(drawn.shape).toBe('arc')
    expect(drawn.radius).toBeCloseTo(137 * DEFAULT_PPU)
    expect(drawn.radius - drawn.inner!).toBeCloseTo(76 * DEFAULT_PPU)
    expect(drawn.width).toBeCloseTo(drawn.radius * Math.SQRT2)
    expect(drawn.seats).toHaveLength(4)
    for (const seat of drawn.seats) expect(Math.hypot(seat.x, seat.y - drawn.cy!)).toBeCloseTo(drawn.radius + SEAT_OFFSET)
  })

  it('is drawn the same shape everywhere', () => {
    expect(deriveSizeUnits(curved)).toEqual({ shape: 'arc', diameter: 274 })
    const drawn = getTableGeometry(curved)
    const { pathD, view } = tableOutline(drawn)
    expect(pathD).toBe(tablePath(drawn))
    expect(pathD).toContain(`A ${drawn.inner} ${drawn.inner}`)
    expect(view).toEqual({ x: -drawn.width / 2, y: -drawn.height / 2, w: drawn.width, h: drawn.height })
    for (const place of placesAround(drawn)) expect(Math.hypot(place.x, place.y - drawn.cy!)).toBeCloseTo(drawn.radius)
    const box = tableBox(curved, DEFAULT_PPU)
    expect([box.hw, box.hh]).toEqual([expect.closeTo(drawn.width / 2), expect.closeTo(drawn.height / 2)])
  })

  it('leaves the floor inside the curve free for other things', () => {
    const drawn = getTableGeometry(curved)
    // No chairs, so that only the table itself is in question.
    const other = { ...curved, type: 'sweetheart', capacity: 2, rotation: 0, sizeUnits: { shape: 'circle' as const, diameter: 20 } }
    const table = { ...curved, rotation: 0 }
    // In the hollow under the curve, and then on the table itself.
    expect(overlappingTables([table, { ...other, y: drawn.cy! }])).toHaveLength(0)
    expect(overlappingTables([table, { ...other, y: drawn.cy! - (drawn.radius + drawn.inner!) / 2 }])).toHaveLength(1)
  })

  it('lets a straight table sit in the hollow of a big curve', () => {
    const big = { ...curved, rotation: 0, sizeUnits: { shape: 'arc' as const, diameter: 600 } }
    const drawn = getTableGeometry(big)
    const other = { type: 'rect', capacity: 4, x: 0, rotation: 0, sizeUnits: { shape: 'rect' as const, width: 60, height: 40 }, perSideSeats: { top: 0, right: 0, bottom: 0, left: 0 } }
    const innerTop = drawn.cy! - drawn.inner!
    expect(overlappingTables([big, { ...other, y: innerTop + 45 }])).toHaveLength(0)
  })

  it('is the size it was given with every chair taken', () => {
    expect(getTableGeometry({ ...curved, capacity: 6 }).radius).toBeCloseTo(137 * DEFAULT_PPU)
    expect(deriveSizeUnits({ ...curved, capacity: 6 })).toEqual({ shape: 'arc', diameter: 274 })
  })

  it('keeps names inside the band', () => {
    const drawn = getTableGeometry(curved)
    const inside = getTableInterior(drawn)
    const far = (x: number, y: number) => Math.hypot(x, y - drawn.cy!)
    expect(inside.width).toBeGreaterThan(0)
    expect(far(inside.width / 2, inside.offsetY - inside.height / 2)).toBeLessThan(drawn.radius)
    expect(far(0, inside.offsetY + inside.height / 2)).toBeGreaterThan(drawn.inner!)
  })

  it('can be published on a venue page layout', () => {
    const tables = { t: { id: 't', type: 'serpentine', sizeUnits: { shape: 'arc', diameter: 274 } } }
    const read = venuePageSchema.shape.layouts.parse([{ name: 'Barn', room: { tables } }])
    expect(read[0]!.room.tables.t!.sizeUnits).toEqual({ shape: 'arc', diameter: 274 })
  })
})
