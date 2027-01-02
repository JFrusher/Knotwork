import { migrate } from '@jfrusher/knotwork'
import { createStore } from 'zustand'
import { extract } from '@/lib/library/items'
import type { SeatingSource } from './sliceBridge'

type Raw = Record<string, unknown>

/**
 * A room with no wedding behind it, such as a venue's layout: no guests, and
 * its own undo. `onChange` is told the room after each change, as the library
 * and a venue page keep one.
 */
export function roomSource(room: unknown, onChange: (room: Raw) => void) {
  const past: Raw[] = []
  const future: Raw[] = []
  const held = (seating: Raw) => {
    const raw = { seating, guests: {} }
    return { raw: raw as SeatingSource['raw'], doc: migrate(raw) }
  }
  const store = createStore<SeatingSource>()((set, get) => {
    const show = (seating: Raw) => {
      set(held(seating))
      // `extract` keeps nothing of a room with no tables, and one being drawn may have none yet.
      onChange((extract('room', { seating }) as Raw | null) ?? { ...seating, tables: {} })
    }
    const now = () => get().raw['seating'] as Raw
    const step = (from: Raw[], to: Raw[]) => {
      const next = from.pop()
      if (!next) return
      to.push(now())
      show(next)
    }
    return {
      ...held((room ?? {}) as Raw),
      status: 'ready',
      saveError: null,
      roomOnly: true,
      setSlices: (entries) => {
        const written = entries.find(([slice]) => slice === 'seating')
        if (!written) return
        past.push(now())
        future.length = 0
        show(written[1] as Raw)
      },
      undo: () => step(past, future),
      redo: () => step(future, past),
    }
  })
  return store
}
