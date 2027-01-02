import { describe, expect, it } from 'vitest'
import { LAYOUTS } from './tableLayouts'
import { overlappingTables } from './tableOverlap'
import { seatCountFromPerSide } from './tableTypes'
import { useStore } from '../store/useStore'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { getAdaptedSeatsForDrag, tableBox } from './seatPositions'
import { checkCrossSlice } from '@/lib/documents/crossSliceValidation'
import { openPlan } from '../test/openPlan'

const add = (name: (typeof LAYOUTS)[number], pixelsPerUnit?: number) => {
  openPlan({ tables: {}, settings: { pixelsPerUnit } } as never)
  useStore.getState().addLayout(name, 500, 400)
  return Object.values(useStore.getState().tables)
}

describe('ready-made layouts', () => {
  it.each(LAYOUTS)('%s has no chair or table in another one’s way', (name) => {
    for (const ppu of [undefined, 0.4, 1.3]) {
      const tables = add(name, ppu)
      expect(tables.length).toBeGreaterThan(2)
      expect(overlappingTables(tables, { pixelsPerUnit: ppu })).toEqual([])
      // 'banquet' is the venue page's Trestle, which is what its stock is counted by.
      expect(new Set(tables.map((table) => table.type))).toEqual(new Set(['banquet']))
      for (const table of tables) expect(table.capacity).toBe(seatCountFromPerSide(table.perSideSeats))
    }
  })

  it('seats a long row down both sides and at its two ends, and numbers each table', () => {
    const tables = add('Long row')
    expect(tables.map((table) => table.capacity)).toEqual([7, 6, 7])
    expect(tables.map((table) => table.label)).toEqual(['Table 1', 'Table 2', 'Table 3'])
  })

  it('goes back in one undo', () => {
    add('U shape')
    useKnotworkStore.getState().undo()
    expect(useStore.getState().tables).toEqual({})
  })
})

const lay = (name: (typeof LAYOUTS)[number], pixelsPerUnit = 0.7) => {
  openPlan({ settings: { pixelsPerUnit } as never })
  useStore.getState().addLayout(name, 600, 400)
  return Object.values(useStore.getState().tables)
}

describe.each(LAYOUTS)('the chairs of %s', (name) => {
  it('stay where they were laid when another table is dragged', () => {
    const tables = lay(name)
    const moved = tables.filter((table) => {
      const others = tables.filter((other) => other.id !== table.id).map((other) => tableBox(other, 0.7))
      return getAdaptedSeatsForDrag(table, 0.7, others) !== null
    })
    expect(moved.map((table) => table.label)).toEqual([])
  })
})

describe.each(LAYOUTS.filter((name) => name !== 'Herringbone'))('%s', (name) => {
  it.each([0.4, 0.7, 1.3])('is joined up at %s px a cm, as one shape', (ppu) => {
    const boxes = lay(name, ppu).map((table) => tableBox(table, ppu))
    const gap = (a: (typeof boxes)[number], b: (typeof boxes)[number]) =>
      Math.max(Math.abs(a.cx - b.cx) - a.hw - b.hw, Math.abs(a.cy - b.cy) - a.hh - b.hh)
    const joined = new Set([boxes[0]])
    for (const box of joined) for (const other of boxes) if (gap(box, other) <= 2) joined.add(other)
    expect(joined.size).toBe(boxes.length)
  })
})

// Review findings: checks that fail before their fix.
describe.each(LAYOUTS)('%s', (name) => {
  it.each([0.25, 0.31, 0.5])('keeps its chairs on a plan at %s px a cm', (ppu) => {
    const tables = lay(name, ppu)
    const moved = tables.filter((table) => getAdaptedSeatsForDrag(table, ppu, tables.filter((other) => other.id !== table.id).map((other) => tableBox(other, ppu))) !== null)
    expect(moved.map((table) => table.label)).toEqual([])
  })

  it('is centred where it is laid', () => {
    const boxes = lay(name).map((table) => tableBox(table, 0.7))
    const mid = (low: number[], high: number[]) => (Math.min(...low) + Math.max(...high)) / 2
    expect(Math.abs(mid(boxes.map((b) => b.cx - b.hw), boxes.map((b) => b.cx + b.hw)) - 600)).toBeLessThanOrEqual(2)
    expect(Math.abs(mid(boxes.map((b) => b.cy - b.hh), boxes.map((b) => b.cy + b.hh)) - 400)).toBeLessThanOrEqual(2)
  })
})

it('a turned round table covers the same floor', () => {
  const round = { type: 'round', capacity: 8, x: 0, y: 0 }
  expect(tableBox({ ...round, rotation: 45 }, 0.7)).toEqual(tableBox({ ...round, rotation: 0 }, 0.7))
})

it('Herringbone keeps the biggest chairs out of each other’s way', () => {
  for (const pixelsPerUnit of [0.4, 0.7, 1.3, 3]) {
    openPlan({ settings: { pixelsPerUnit, chairSizeUnits: 90 } as never })
    useStore.getState().addLayout('Herringbone', 600, 400)
    expect(overlappingTables(Object.values(useStore.getState().tables), { pixelsPerUnit, chairSizeUnits: 90 })).toEqual([])
  }
})

it('T shape clears its inner corners with chairs up to a place setting wide', () => {
  const bad: string[] = []
  // Past 60 cm, chairs three to a trestle already touch each other along the run.
  for (const chairSizeUnits of [45, 50, 55, 60])
    for (let pixelsPerUnit = 0.35; pixelsPerUnit <= 2; pixelsPerUnit += 0.01) {
      openPlan({ settings: { pixelsPerUnit, chairSizeUnits } as never })
      useStore.getState().addLayout('T shape', 600, 400)
      if (overlappingTables(Object.values(useStore.getState().tables), { pixelsPerUnit, chairSizeUnits }).length) bad.push(`${pixelsPerUnit.toFixed(2)}/${chairSizeUnits}`)
    }
  expect(bad).toEqual([])
})

it('a turned round table moves its chairs away from its neighbour, not from where the neighbour would be unturned', () => {
  const round = { type: 'round', capacity: 8, x: 0, y: 0 }
  const above = [{ cx: 0, cy: -110, hw: 30, hh: 30 }]
  const onFloor = (rotation: number) =>
    getAdaptedSeatsForDrag({ ...round, rotation }, 0.7, above)!.seats.map((seat) => {
      const turn = (rotation * Math.PI) / 180
      return seat.x * Math.sin(turn) + seat.y * Math.cos(turn)
    })
  // No chair is left nearer the neighbour than it is on the same table unturned.
  expect(Math.min(...onFloor(90))).toBeCloseTo(Math.min(...onFloor(0)))
})

it('tables meeting only at a corner still move their chairs out of each other’s way', () => {
  const table = { type: 'rect', capacity: 8, x: 0, y: 0, sizeUnits: { shape: 'rect' as const, width: 200 / 0.7, height: 92 / 0.7 } }
  expect(getAdaptedSeatsForDrag(table, 0.7, [{ cx: 200, cy: 92, hw: 100, hh: 46 }])).not.toBeNull()
})

it('a cabaret table at an odd angle leaves a neighbour beyond its curve alone', () => {
  const cabaret = tableBox({ type: 'cabaret', capacity: 6, x: 0, y: 0, rotation: 45 }, 0.7)
  expect(getAdaptedSeatsForDrag({ type: 'rect', capacity: 10, x: 0, y: -155 }, 0.7, [cabaret])).toBeNull()
})

it('guests on chairs that stay keep them, and the moved ones take the new chairs', () => {
  const table = { id: 't', label: 'T', type: 'banquet', capacity: 6, x: 0, y: 0, rotation: 0, seatMode: 'seat' as const, perSideSeats: { top: 3, bottom: 3, left: 0, right: 0 }, assignedGuestIds: ['a', 'b', 'c', 'd', null, 'f'] }
  openPlan({ tables: { t: table } } as never)
  const { patch } = getAdaptedSeatsForDrag(table, 0.7, [{ cx: 0, cy: -80, hw: 60, hh: 30 }])!
  const store = useStore.getState()
  store.moveTables({ t: { ...store.tables.t, ...patch } as typeof store.tables.t })
  // top empties; bottom keeps d, -, f and gains nothing it did not need; a, b, c sit in free chairs.
  expect(useStore.getState().tables.t.assignedGuestIds).toEqual(['d', 'a', 'f', 'b', 'c', null])
})

it.each(['a drag', 'setting seats per side'])('after %s moves chairs, the next guest can still be saved', (change) => {
  const table = { id: 't', label: 'T', type: 'banquet', capacity: 6, x: 0, y: 0, rotation: 0, seatMode: 'seat' as const, perSideSeats: { top: 3, bottom: 3, left: 0, right: 0 }, assignedGuestIds: ['a', 'b', 'c', 'd', null, 'f'] }
  const guests = Object.fromEntries(['a', 'b', 'c', 'd', 'f', 'g'].map((id) => {
    const seat = (table.assignedGuestIds as (string | null)[]).indexOf(id)
    return [id, { id, firstName: id, lastName: '', assignedTableId: seat < 0 ? null : 't', assignedSeatId: seat < 0 ? null : `seat_t_${seat}` }]
  }))
  openPlan({ tables: { t: table }, guests } as never)
  const store = useStore.getState()
  if (change === 'a drag') {
    const { patch } = getAdaptedSeatsForDrag(table, 0.7, [{ cx: 0, cy: -80, hw: 60, hh: 30 }])!
    store.moveTables({ t: { ...store.tables.t, ...patch } as typeof store.tables.t })
  } else store.setPerSideSeats('t', { top: 0, bottom: 4, left: 1, right: 1 })
  useStore.getState().assignGuest('g', 't', useStore.getState().tables.t.assignedGuestIds.indexOf(null))
  expect(checkCrossSlice(useKnotworkStore.getState().raw).errors).toEqual([])
})
