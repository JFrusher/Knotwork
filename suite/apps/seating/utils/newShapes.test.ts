import { describe, expect, it } from 'vitest'
import { seatNormal, tableOutline } from './floorPlanSvg'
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
