import { describe, expect, it } from 'vitest'
import { LAYOUTS } from './tableLayouts'
import { overlappingTables } from './tableOverlap'
import { seatCountFromPerSide } from './tableTypes'
import { useStore } from '../store/useStore'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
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
