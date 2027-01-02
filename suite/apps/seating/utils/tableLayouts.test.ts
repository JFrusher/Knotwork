import { describe, expect, it } from 'vitest'
import { LAYOUTS } from './tableLayouts'
import { overlappingTables } from './tableOverlap'
import { seatCountFromPerSide } from './tableTypes'
import { useStore } from '../store/useStore'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { getAdaptedSeatsForDrag, tableBox } from './seatPositions'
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
