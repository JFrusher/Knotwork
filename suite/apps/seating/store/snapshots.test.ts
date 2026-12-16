import { describe, it, expect, beforeEach } from 'vitest'
import { useStore } from './useStore'
import { openPlan } from '../test/openPlan'
import type { Plan } from './types'

const s = () => useStore.getState()

beforeEach(() => {
  openPlan({ meta: { weddingName: 'Test', venue: '', date: '', partners: ['', ''] } } as unknown as Partial<Plan>)
})

describe('snapshots', () => {
  it('put back where guests sit, and leave the guest list as it is now', () => {
    const table = s().addTable({ type: 'round', x: 0, y: 0 })!.meta!.newTableId as string
    const sam = s().addGuest({ firstName: 'Sam', lastName: 'Lee' })!.meta!.newGuestId as string
    s().assignGuest(sam, table)
    const snap = s().saveSnapshot('before')

    // Afterwards: Sam is moved off the table and renamed, and a new guest arrives.
    s().unassignGuest(sam)
    s().updateGuest(sam, { firstName: 'Samuel', dietary: 'Vegan' })
    const late = s().addGuest({ firstName: 'Late', lastName: 'Comer' })!.meta!.newGuestId as string
    s().restoreSnapshot(snap.id)

    expect(s().guests[sam]!.assignedTableId).toBe(table)
    expect(s().tables[table]!.assignedGuestIds).toContain(sam)
    // Seating does not own names or diets: restoring a seating must not undo an edit made on the guest list.
    expect(s().guests[sam]!.firstName).toBe('Samuel')
    expect(s().guests[sam]!.dietary).toBe('Vegan')
    expect(s().guests[late]).toBeDefined()
  })

  it('does not keep a copy of the guest list', () => {
    s().addGuest({ firstName: 'Sam', lastName: 'Lee' })
    const snap = s().saveSnapshot('before')
    expect(JSON.stringify(snap.state)).not.toContain('Lee')
  })

  it('keeps every other guest in their own seat when one who sat beside them has gone', () => {
    const table = s().addTable({ type: 'round', x: 0, y: 0 })!.meta!.newTableId as string
    s().setSeatMode(table, 'seat')
    const a = s().addGuest({ firstName: 'A', lastName: 'One' })!.meta!.newGuestId as string
    const b = s().addGuest({ firstName: 'B', lastName: 'Two' })!.meta!.newGuestId as string
    s().assignGuest(a, table, 0)
    s().assignGuest(b, table, 2)
    const snap = s().saveSnapshot('before')
    s().removeGuests([a])
    s().restoreSnapshot(snap.id)

    expect(s().tables[table]!.assignedGuestIds[2]).toBe(b)
    expect(s().guests[b]!.assignedSeatId).toBe(`seat_${table}_2`)
  })
})
