import { useStore as useZustand, type StoreApi } from 'zustand'
import { useKnotworkStore, type KnotworkState, type WriteOptions } from '@/lib/store/useKnotworkStore'
import { readGuests } from '@/lib/model/slices'
import { followMoves } from '@/lib/seating/pins'
import { planFrom, slicesOf } from './plan'
import type { Plan } from './types'

/**
 * Where Seating's plan lives: the wedding in the shared store, unless a screen
 * hands it a room of its own with `setSource`. Seating's own code reaches the
 * plan only through here (`source.test.ts`). Shared pieces it shows, such as
 * the guest import and Charis, still use the wedding: a screen with another
 * source must leave them out.
 *
 * Seating started as Tableaux, the one tool with a back end of its own: an Express server, a
 * Supabase account, plan revisions and optimistic concurrency. All of that is
 * the shell's job now — it stores the wedding locally, syncs it to the
 * account, and resolves conflicts across devices — so what is left here is
 * the part that was always Seating's: the plan itself. See `plan.ts` for how
 * it is read and written.
 */

/** What Seating needs of wherever its plan is kept. */
export type SeatingSource = Pick<KnotworkState, 'status' | 'raw' | 'doc' | 'saveError' | 'setSlices' | 'undo' | 'redo'> & {
  /** A view onto part of the wedding, such as a further sitting: saved with it. */
  ofWedding?: true
  /** A room with no guests to seat, such as a venue's layout: Seating shows none of its guest side. */
  roomOnly?: true
}

let source: StoreApi<SeatingSource> = useKnotworkStore
let listener: (state: SeatingSource, prev: SeatingSource) => void
let reread: () => void
let stop: () => void

/** The source as it stands: for handlers, where `useSource` cannot be used. */
export const readSource = () => source.getState()

/** A part of the source, followed by a component. */
export const useSource = <T,>(select: (state: SeatingSource) => T): T => useZustand(source, select)

/** True while the plan is the wedding's own. */
export const isWedding = () => source === useKnotworkStore || source.getState().ofWedding === true

/** Seating's store follows the source from here; `setSource` moves it with it. */
export function followSource(onChange: typeof listener, onSwap: typeof reread): void {
  listener = onChange
  reread = onSwap
  stop = source.subscribe(listener)
}

/** Points Seating at another plan. */
export function setSource(next: StoreApi<SeatingSource>): void {
  stop()
  source = next
  stop = source.subscribe(listener)
  reread()
}

/** Back to the wedding. */
export const resetSource = () => setSource(useKnotworkStore)

export const isRoomOnly = () => source.getState().roomOnly === true

/** The plan the source holds now. */
export function readDoc(): Plan {
  const { raw, doc } = source.getState()
  return planFrom(raw, doc.event)
}

/** True only while Seating's own write is being made. */
let writing = false

/**
 * Whether the change the wedding is announcing is Seating's own write, being
 * made now. The store already shows it, so it is not read back.
 *
 * Asked of the moment rather than of the objects: an undo can bring back the
 * very objects Seating last wrote while it is showing something newer.
 */
export function isWriting(): boolean {
  return writing
}

/**
 * Into the wedding, as one step on its history. A pinned guest moved by hand
 * takes their pin to the new table in the same step: pins hold the engine,
 * never the person.
 */
export function writeDoc(plan: Plan, options: WriteOptions): void {
  const { guests, seating } = slicesOf(plan)
  const stored = source.getState().raw['seatingBrief']
  const pins = followMoves(stored, readGuests(source.getState().doc), guests)
  const brief: Array<['seatingBrief', unknown]> = pins ? [['seatingBrief', { ...(typeof stored === 'object' ? stored : {}), pins }]] : []
  writing = true
  try {
    source.getState().setSlices(
      [
        ['guests', guests],
        ['seating', seating],
        ...brief,
      ],
      options,
    )
  } finally {
    writing = false
  }
}
