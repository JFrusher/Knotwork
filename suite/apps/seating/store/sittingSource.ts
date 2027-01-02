import { migrate } from '@jfrusher/knotwork'
import { create, createStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useKnotworkStore, type KnotworkState } from '@/lib/store/useKnotworkStore'
import { readSittings, stillComing, withOnly, type Sitting } from '@/lib/seating/sittings'
import { seatId } from '../utils/ids'
import { readSource, setSource, type SeatingSource } from './sliceBridge'

/**
 * A further sitting, shown to Seating as if it were the wedding: its room and
 * tables in place of the first sitting's, and each guest in the seat they have
 * in it. So every tool works on the sitting in view, and undo is the wedding's.
 * What is not a room or a seat (the guest list, groups, rules, settings) is
 * the same in every sitting.
 */

/** What of the `seating` slice each sitting has its own of. */
const OWN = ['room', 'tables', 'zones', 'wallElements', 'pillars', 'snapshots'] as const

type Raw = Record<string, unknown>
const record = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {})
const only = (from: Raw, keys: readonly string[]): Raw => Object.fromEntries(keys.filter((k) => k in from).map((k) => [k, from[k]]))
const without = (from: Raw, keys: readonly string[]): Raw => Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k)))

/** The sitting Seating shows; null is the first, the wedding's `seating`. */
export const useViewed = create<{ id: string | null }>(() => ({ id: null }))

let unfollow = () => {}

/** The wedding's further sittings, by id and name, followed by a component. */
export function useSittings(): Array<[id: string, name: string]> {
  const entries = useKnotworkStore(useShallow((s) => readSittings(s.doc).map((sitting) => `${sitting.id}\n${sitting.name}`)))
  return entries.map((entry) => entry.split('\n') as [string, string])
}

/** The guest list with each at their place in `sitting`. */
function seatedIn(guests: Raw, sitting: Sitting): Raw {
  const places = new Map<unknown, { assignedTableId: string; assignedSeatId: string | null }>()
  for (const [tableId, table] of Object.entries(sitting.tables)) {
    ;(table['assignedGuestIds'] as unknown[]).forEach((guest, index) => {
      if (guest) places.set(guest, { assignedTableId: tableId, assignedSeatId: table['seatMode'] === 'seat' ? seatId(tableId, index) : null })
    })
  }
  return Object.fromEntries(
    Object.entries(guests).map(([id, guest]) => [id, { ...record(guest), ...(places.get(id) ?? { assignedTableId: null, assignedSeatId: null }) }]),
  )
}

function view(wedding: KnotworkState, sitting: Sitting): SeatingSource {
  const raw = record(wedding.raw)
  const mine: Raw = {
    ...raw,
    seating: { ...without(record(raw['seating']), OWN), ...only(sitting, OWN) },
    guests: seatedIn(record(raw['guests']), sitting),
    // Pins hold a guest to a table, and another sitting has its own tables.
    seatingBrief: { ...record(raw['seatingBrief']), pins: sitting['pins'] ?? {} },
  }
  return {
    status: wedding.status,
    raw: mine as KnotworkState['raw'],
    doc: migrate(mine),
    saveError: wedding.saveError,
    undo: wedding.undo,
    redo: wedding.redo,
    setSlices: (entries, options) => write(sitting.id, entries, options),
  }
}

/** What Seating writes while a sitting is in view, put where the wedding keeps it. */
function write(id: string, entries: Parameters<SeatingSource['setSlices']>[0], options: Parameters<SeatingSource['setSlices']>[1]): void {
  const wedding = useKnotworkStore.getState()
  const raw = record(wedding.raw)
  const sittings = readSittings(wedding.doc)
  const found = sittings.find((sitting) => sitting.id === id)
  if (!found) throw new Error('That sitting has been removed')
  let next: Sitting = found
  const out: typeof entries = []
  for (const [slice, value] of entries) {
    if (slice === 'seating') {
      const written = record(value)
      next = { ...next, ...(only(written, OWN) as Partial<Sitting>) }
      out.push(['seating', { ...without(written, OWN), ...only(record(raw['seating']), OWN) }])
    } else if (slice === 'seatingBrief') {
      const { pins, ...brief } = record(value)
      next = { ...next, pins }
      out.push(['seatingBrief', { ...brief, pins: record(raw['seatingBrief'])['pins'] ?? {} }])
    } else if (slice === 'guests') {
      // Who they are is the wedding's; where they sit here stays with the sitting.
      const theirs = record(raw['guests'])
      out.push([
        'guests',
        Object.fromEntries(
          Object.entries(record(value)).map(([guestId, guest]) => {
            const held = record(theirs[guestId])
            const gone = record(guest)['rsvpStatus'] === 'declined'
            return [
              guestId,
              {
                ...record(guest),
                assignedTableId: gone ? null : (held['assignedTableId'] ?? null),
                assignedSeatId: gone ? null : (held['assignedSeatId'] ?? null),
              },
            ]
          }),
        ),
      ])
    } else out.push([slice, value])
  }
  // Someone deleted or declined from here leaves their chair at the first sitting too.
  const guests = out.find(([slice]) => slice === 'guests')
  if (guests) {
    const here = stillComing(migrate({ ...raw, guests: guests[1] }))
    const seating = record(out.find(([slice]) => slice === 'seating')?.[1] ?? raw['seating'])
    const cleared = { ...seating, tables: withOnly(seating['tables'], here) }
    const others = out.filter(([slice]) => slice !== 'seating')
    out.splice(0, out.length, ...others, ['seating', cleared])
  }
  out.push(['sittings', { ...record(raw['sittings']), sittings: sittings.map((sitting) => (sitting.id === id ? next : sitting)) }])
  wedding.setSlices(out, options)
}

/** Points Seating at a sitting, or with null back at the first. */
export function showSitting(id: string | null): void {
  unfollow()
  unfollow = () => {}
  useViewed.setState({ id })
  if (id === null) return setSource(useKnotworkStore)
  const held = () => readSittings(useKnotworkStore.getState().doc).find((sitting) => sitting.id === id)
  const first = held()
  if (!first) throw new Error('That sitting has been removed')
  const store = createStore<SeatingSource>()(() => view(useKnotworkStore.getState(), first))
  unfollow = useKnotworkStore.subscribe((wedding, prev) => {
    if (wedding.raw === prev.raw) return store.setState({ saveError: wedding.saveError, status: wedding.status })
    const sitting = held()
    // Removed on another device, or a different wedding opened.
    if (!sitting) return showSitting(null)
    store.setState(view(wedding, sitting))
  })
  setSource(store)
}

const save = (sittings: Sitting[], label: string) => {
  const wedding = useKnotworkStore.getState()
  wedding.setSlices([['sittings', { ...record(record(wedding.raw)['sittings']), sittings }]], { label })
}

/** A new sitting, starting as a copy of the one in view, and shown. */
export function addSitting(id: string): void {
  const { raw } = readSource()
  const sittings = readSittings(useKnotworkStore.getState().doc)
  const copy = {
    ...only(record(record(raw)['seating']), OWN),
    tables: withOnly(record(record(raw)['seating'])['tables'], stillComing(useKnotworkStore.getState().doc)),
    snapshots: [],
    pins: record(record(raw)['seatingBrief'])['pins'] ?? {},
    id,
    name: `Sitting ${sittings.length + 2}`,
  }
  save([...sittings, copy], 'adding a sitting')
  showSitting(id)
}

export function renameSitting(id: string, name: string): void {
  save(
    readSittings(useKnotworkStore.getState().doc).map((sitting) => (sitting.id === id ? { ...sitting, name } : sitting)),
    'renaming a sitting',
  )
}

export function removeSitting(id: string): void {
  showSitting(null)
  save(
    readSittings(useKnotworkStore.getState().doc).filter((sitting) => sitting.id !== id),
    'removing a sitting',
  )
}
