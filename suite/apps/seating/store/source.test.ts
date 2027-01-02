import { emptyKnotwork, migrate } from '@jfrusher/knotwork'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { createStore } from 'zustand'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { setSource, type SeatingSource } from './sliceBridge'
import { useStore } from './useStore'

/** A room with no wedding behind it: one step of history, and nothing saved. */
const room = createStore<SeatingSource>()((set, get) => {
  const held = (raw: SeatingSource['raw']) => ({ raw, doc: migrate(raw) })
  let before = held(emptyKnotwork() as unknown as SeatingSource['raw'])
  return {
    ...before,
    status: 'ready',
    saveError: null,
    setSlices: (entries) => {
      before = held(get().raw)
      set(held({ ...(get().raw as object), ...Object.fromEntries(entries) } as SeatingSource['raw']))
    },
    undo: () => set(before),
    redo: () => {},
  }
})

it('draws, saves and undoes a room that is not the wedding', () => {
  const wedding = useKnotworkStore.getState().raw
  setSource(room)
  expect(useStore.getState().loaded).toBe(true)

  useStore.getState().addTable({ type: 'round', x: 100, y: 100 })
  expect(Object.keys((room.getState().doc.seating as { tables: object }).tables)).toHaveLength(1)
  expect(useKnotworkStore.getState().raw).toBe(wedding)

  room.getState().undo()
  expect(Object.keys(useStore.getState().tables)).toHaveLength(0)
})

it('goes back to the wedding, read or not', () => {
  setSource(useKnotworkStore)
  expect(useStore.getState().loaded).toBe(false)
})

it("is the only way Seating's own code reaches the wedding store", () => {
  const root = join(__dirname, '..')
  const reaching = (readdirSync(root, { recursive: true }) as string[]).filter(
    (file) => /\.tsx?$/.test(file) && !/\.test\.|^test[\\/]/.test(file) && readFileSync(join(root, file), 'utf8').includes('useKnotworkStore'),
  )
  expect(reaching.sort()).toEqual([join('store', 'sittingSource.ts'), join('store', 'sliceBridge.ts')])
})
