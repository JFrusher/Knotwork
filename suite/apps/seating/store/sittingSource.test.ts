import { afterEach, beforeEach, expect, it } from 'vitest'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { readSittings } from '@/lib/seating/sittings'
import { openPlan } from '../test/openPlan'
import { addSitting, removeSitting, showSitting, useViewed } from './sittingSource'
import { useStore } from './useStore'

const wedding = () => useKnotworkStore.getState()
const first = () => wedding().doc.seating as { tables: Record<string, { assignedGuestIds: string[] }> }
const dinner = () => readSittings(wedding().doc)[0]!

let a: string
let b: string

beforeEach(() => {
  openPlan({})
  const s = useStore.getState()
  s.addGuest({ firstName: 'Ada' })
  s.addTable({ type: 'round', x: 100, y: 100 })
  s.addTable({ type: 'round', x: 500, y: 100 })
  ;[a, b] = Object.keys(useStore.getState().tables) as [string, string]
  useStore.getState().assignGuest(Object.keys(useStore.getState().guests)[0]!, a)
})
afterEach(() => showSitting(null))

const ada = () => Object.keys(wedding().doc.guests)[0]!

it('copies the room, then seats the same guest elsewhere without moving them at the first', () => {
  addSitting('s1')
  expect(useStore.getState().guests[ada()]!.assignedTableId).toBe(a)

  useStore.getState().assignGuest(ada(), b)

  expect(useStore.getState().guests[ada()]!.assignedTableId).toBe(b)
  expect(dinner().tables[b]!['assignedGuestIds']).toEqual([ada()])
  expect(first().tables[a]!.assignedGuestIds).toEqual([ada()])
  showSitting(null)
  expect(useStore.getState().guests[ada()]!.assignedTableId).toBe(a)
})

it('undoes a change made in the sitting in view', () => {
  addSitting('s1')
  useStore.getState().assignGuest(ada(), b)

  wedding().undo()

  expect(useStore.getState().guests[ada()]!.assignedTableId).toBe(a)
})

it('clears someone deleted from the second sitting out of the first too', () => {
  addSitting('s1')
  useStore.getState().removeGuests([ada()])

  expect(Object.keys(wedding().doc.guests)).toEqual([])
  expect(first().tables[a]!.assignedGuestIds).toEqual([])
  expect(dinner().tables[a]!['assignedGuestIds']).toEqual([])
})

it('goes back to the first sitting when the one in view is removed', () => {
  addSitting('s1')
  removeSitting('s1')

  expect(useViewed.getState().id).toBeNull()
  expect(readSittings(wedding().doc)).toEqual([])
})

it('goes back to the first when undo takes the sitting away', () => {
  addSitting('s1')
  wedding().undo()

  expect(useViewed.getState().id).toBeNull()
})
