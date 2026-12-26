import { expect, test } from 'vitest'
import { toTemplate } from '@/lib/data/template'
import { planFrom, slicesOf } from '../store/plan'
import { computeWarnings } from './warnings'

const venueStock = { venue: 'The Barn', stock: [{ type: 'round' as const, size: '', seats: 8, quantity: 1 }] }
const table = (id: string, type: string) => ({ id, label: id, type, capacity: 8, designation: null, assignedGuestIds: [] })
const warned = (...types: string[]) =>
  computeWarnings({ tables: Object.fromEntries(types.map((type, i) => [`t${i}`, table(`t${i}`, type)])), venueStock })
    .filter((w) => w.kind === 'venue-stock')
    .map((w) => w.message)

test('more tables of a listed shape than the venue has is warned, and nothing else', () => {
  expect(warned('round')).toEqual([])
  expect(warned('round', 'round')).toEqual(['Round tables: your plan has 2, The Barn has 1.'])
  expect(warned('round', 'banquet', 'banquet')).toEqual([])
})

test('Seating writes the venue’s numbers back with the rest of the plan', () => {
  const event = { coupleNames: '', venueName: '', date: '', partners: undefined } as unknown as Parameters<typeof planFrom>[1]
  expect(slicesOf(planFrom({ seating: { venueStock } }, event)).seating.venueStock).toEqual(venueStock)
})

test('a wedding shared as a plan does not say whose venue it was', () => {
  expect((toTemplate({ seating: { venueStock } }).seating as { venueStock?: unknown }).venueStock).toBeUndefined()
})

test('a venue taken off the wedding is not written back by Seating', () => {
  const event = {} as Parameters<typeof planFrom>[1]
  const before = planFrom({ seating: { venueStock } }, event)
  // Seating follows the wedding by merging the new plan over its own state.
  expect({ ...before, ...planFrom({ seating: {} }, event) }.venueStock).toBeUndefined()
})

test('warns when more are coming than the venue seats', () => {
  const coming = (id: string) => ({ id, fullName: id, dietary: '', dietaryRaw: '', rsvpStatus: 'confirmed' as const, assignedTableId: null })
  const warned = (max: number) =>
    computeWarnings({ guests: { a: coming('a'), b: coming('b') }, venueStock: { venue: 'The Barn', stock: [], maxGuests: max } })
      .filter((w) => w.kind === 'venue-stock')
      .map((w) => w.message)
  expect(warned(1)).toEqual(['You have 2 coming, The Barn seats 1.'])
  expect(warned(2)).toEqual([])
})
