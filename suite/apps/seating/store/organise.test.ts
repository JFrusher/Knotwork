import { beforeEach, describe, expect, test } from 'vitest'
import { newGuest } from '@/lib/model/factories'
import { actionCreators, addConstraint, addToFamily, createFamily, createGroup, dissolveGroup, mergeGroups, removeConstraint, removeFromFamily } from './actions'
import { applyPatch } from './patch'
import { emptyPlan } from './plan'
import type { Action, Guest, Plan } from './types'

/**
 * Groups, families and seating rules, through Seating's own commands. Each is
 * recorded twice — on the group and on the guest — and a rule names a pair.
 */

const guest = (id: string, firstName: string): Guest =>
  ({ ...newGuest({ id, firstName, rsvpStatus: 'confirmed' }), fullName: firstName, assignedSeatId: null }) as Guest

/** The plan after `action`, and what its command said about itself. */
function step(plan: Plan, action: Action): [Plan, Record<string, unknown>] {
  const command = action(plan)
  return command ? [{ ...plan, ...applyPatch(plan, command.payload) }, command.meta ?? {}] : [plan, {}]
}
const run = (plan: Plan, ...actions: Action[]) => actions.reduce((p, a) => step(p, a)[0], plan)

let plan: Plan

beforeEach(() => {
  plan = { ...emptyPlan(), guests: { g1: guest('g1', 'Charis'), g2: guest('g2', 'Alexander'), g3: guest('g3', 'Eleanor') } }
})

test('dissolving a group lets its members go rather than deleting them', () => {
  const [grouped, meta] = step(plan, createGroup(['g1']))
  const groupId = meta.newGroupId as string
  expect(grouped.guests.g1.groupId).toBe(groupId)

  const next = run(grouped, dissolveGroup(groupId))
  expect(Object.keys(next.guests)).toHaveLength(3)
  expect(next.guests.g1.groupId).toBeNull()
})

test('a family records its members on both sides', () => {
  const [withFamily, meta] = step(plan, createFamily())
  const familyId = meta.newFamilyId as string

  let next = run(withFamily, addToFamily(familyId, 'g1'))
  expect(next.families[familyId].memberIds).toEqual(['g1'])
  expect(next.guests.g1.familyId).toBe(familyId)

  next = run(next, removeFromFamily('g1'))
  expect(next.families[familyId]?.memberIds ?? []).toEqual([])
  expect(next.guests.g1.familyId).toBeNull()
})

// A second rule for a pair — the same one again, or its opposite — only ever
// adds a warning that cannot be cleared.
test('a pair with a rule cannot be given another, in either order', () => {
  const next = run(
    plan,
    addConstraint({ kind: 'apart', guestIds: ['g1', 'g2'] }),
    addConstraint({ kind: 'together', guestIds: ['g2', 'g1'] }),
    addConstraint({ kind: 'apart', guestIds: ['g1', 'g2'] }),
  )
  expect(next.constraints.map((c) => c.kind)).toEqual(['apart'])
})

test('a rule about someone and themselves is refused', () => {
  expect(run(plan, addConstraint({ kind: 'apart', guestIds: ['g1', 'g1'] })).constraints).toHaveLength(0)
})

test('removing a rule removes only that rule', () => {
  const next = run(
    plan,
    addConstraint({ kind: 'apart', guestIds: ['g1', 'g2'] }),
    addConstraint({ kind: 'together', guestIds: ['g1', 'g3'] }),
  )
  expect(run(next, removeConstraint(next.constraints[0].id)).constraints.map((c) => c.kind)).toEqual(['together'])
})

// A plus-one goes where their guest goes. Someone deliberately put in another
// family stays where they were put.
describe('a plus-one and families', () => {
  const withPlusOne = (): Plan => ({
    ...plan,
    guests: { ...plan.guests, p1: { ...guest('p1', 'Plus One'), plusOneOf: 'g1' } },
  })

  test('follows their guest into a family', () => {
    const [withFamily, meta] = step(withPlusOne(), createFamily())
    const familyId = meta.newFamilyId as string
    const next = run(withFamily, addToFamily(familyId, 'g1'))
    expect(next.guests.p1.familyId).toBe(familyId)
    expect(next.families[familyId].memberIds).toEqual(['g1', 'p1'])
  })

  test('follows their guest from one family to another', () => {
    const [one, m1] = step(withPlusOne(), createFamily())
    const [two, m2] = step(run(one, addToFamily(m1.newFamilyId as string, 'g1')), createFamily())
    const next = run(two, addToFamily(m2.newFamilyId as string, 'g1'))
    expect(next.guests.p1.familyId).toBe(m2.newFamilyId)
    expect(next.families[m1.newFamilyId as string].memberIds).toEqual([])
  })

  test('stays in a different family someone put them in', () => {
    const [one, m1] = step(withPlusOne(), createFamily())
    const [two, m2] = step(run(one, addToFamily(m1.newFamilyId as string, 'p1')), createFamily())
    const next = run(two, addToFamily(m2.newFamilyId as string, 'g1'))
    expect(next.guests.p1.familyId).toBe(m1.newFamilyId)
    expect(next.families[m2.newFamilyId as string].memberIds).toEqual(['g1'])
  })

  test('leaves the family with their guest', () => {
    const [withFamily, meta] = step(withPlusOne(), createFamily())
    const familyId = meta.newFamilyId as string
    const next = run(withFamily, addToFamily(familyId, 'g1'), addToFamily(familyId, 'p1'), removeFromFamily('g1'))
    expect(next.guests.p1.familyId).toBeNull()
    expect(next.families[familyId].memberIds).toEqual([])
  })
})

describe('family colours', () => {
  const colours = (p: Plan) => Object.values(p.families).map((f) => f.colour)
  const deleteFamily = (id: string): Action => () => ({ type: 'DELETE_FAMILY', label: 'Delete family', payload: { families: { [id]: null } } })

  test('ten families get ten different rings', () => {
    const next = run(plan, ...Array.from({ length: 10 }, () => createFamily()))
    expect(new Set(colours(next)).size).toBe(10)
  })

  test('a deleted family’s colour is the next one given out', () => {
    const [two, meta] = step(run(plan, createFamily()), createFamily())
    const second = meta.newFamilyId as string
    const freed = two.families[second].colour

    const [after, made] = step(run(two, createFamily(), deleteFamily(second)), createFamily())

    expect(after.families[made.newFamilyId as string].colour).toBe(freed)
    expect(new Set(colours(after)).size).toBe(3)
  })
})

test('merging a group takes its families along, and joining a family whose group is gone does not point at it', () => {
  const [a, ma] = step(plan, createGroup(['g1'], { name: 'Uni' }))
  const [b, mb] = step(a, createGroup(['g2'], { name: 'Work' }))
  const [uni, work] = [ma.newGroupId as string, mb.newGroupId as string]
  const [c, mc] = step(b, createFamily({ parentGroupId: uni }))
  const familyId = mc.newFamilyId as string

  const merged = run(c, mergeGroups(uni, work), addToFamily(familyId, 'g3'))
  expect(merged.families[familyId].parentGroupId).toBe(work)
  expect(merged.guests.g3.groupId).toBe(work)

  const stale: Plan = { ...merged, families: { [familyId]: { ...merged.families[familyId], parentGroupId: uni } } }
  expect(run(stale, addToFamily(familyId, 'g2')).guests.g2.groupId).toBeNull()
})

test('dissolving a group or subgroup keeps the families in it', () => {
  const [g, m] = step(plan, actionCreators.createEmptyGroup({ name: 'Work' }))
  const groupId = m.newGroupId as string
  const [sg, m2] = step(g, actionCreators.createSubgroup(groupId))
  const subgroupId = m2.newSubgroupId as string
  const [f, m3] = step(sg, createFamily({ parentSubgroupId: subgroupId }))
  const familyId = m3.newFamilyId as string
  const full = run(f, addToFamily(familyId, 'g1'))

  const noSub = run(full, actionCreators.dissolveSubgroup(subgroupId))
  expect(noSub.families[familyId]).toMatchObject({ parentGroupId: groupId, parentSubgroupId: null })
  expect(noSub.guests.g1).toMatchObject({ groupId, subgroupId: null, familyId })

  const noGroup = run(full, dissolveGroup(groupId))
  expect(noGroup.families[familyId]).toMatchObject({ parentGroupId: null, parentSubgroupId: null })
  expect(noGroup.guests.g1).toMatchObject({ groupId: null, subgroupId: null, familyId })
})

test('a plus-one follows their guest into a group and a subgroup, unless put elsewhere', () => {
  const withPlusOnes: Plan = {
    ...plan,
    guests: { ...plan.guests, g2: { ...plan.guests.g2, plusOneOf: 'g1' }, g3: { ...plan.guests.g3, plusOneOf: 'g1' } },
  }
  const [a, m] = step(withPlusOnes, createGroup(['g3'], { name: 'Own' }))
  const [b, m2] = step(a, actionCreators.createEmptyGroup({ name: 'Uni' }))
  const uni = m2.newGroupId as string
  const inUni = run(b, actionCreators.addToGroup(uni, 'g1'))
  expect(inUni.guests.g2.groupId).toBe(uni)
  expect(inUni.guests.g3.groupId).toBe(m.newGroupId)

  const [c, m3] = step(inUni, actionCreators.createSubgroup(uni))
  const inSub = run(c, actionCreators.addToSubgroup(m3.newSubgroupId as string, 'g1'))
  expect(inSub.guests.g2.subgroupId).toBe(m3.newSubgroupId)
  expect(inSub.subgroups[m3.newSubgroupId as string].memberIds).toEqual(['g1', 'g2'])
})

test('moving one of a family to a group or subgroup moves the whole family', () => {
  const [f, m] = step(plan, createFamily())
  const familyId = m.newFamilyId as string
  const [g, m2] = step(run(f, addToFamily(familyId, 'g1'), addToFamily(familyId, 'g2')), actionCreators.createEmptyGroup({ name: 'Uni' }))
  const uni = m2.newGroupId as string

  const inUni = run(g, actionCreators.addToGroup(uni, 'g1'))
  expect(inUni.families[familyId]).toMatchObject({ parentGroupId: uni, memberIds: ['g1', 'g2'] })
  expect(inUni.groups[uni].memberIds).toEqual(['g1', 'g2'])
  expect(inUni.guests.g2).toMatchObject({ groupId: uni, familyId })

  const [s, m3] = step(inUni, actionCreators.createSubgroup(uni))
  const sg = m3.newSubgroupId as string
  const inSub = run(s, actionCreators.addToSubgroup(sg, 'g2'))
  expect(inSub.families[familyId]).toMatchObject({ parentGroupId: uni, parentSubgroupId: sg })
  expect(inSub.subgroups[sg].memberIds).toEqual(['g1', 'g2'])
})

test('a new group made from one of a family takes the whole family', () => {
  const [f, m] = step(plan, createFamily())
  const familyId = m.newFamilyId as string
  const [next, m2] = step(run(f, addToFamily(familyId, 'g1'), addToFamily(familyId, 'g2')), createGroup(['g1'], { name: 'Uni' }))
  expect(next.groups[m2.newGroupId as string].memberIds).toEqual(['g1', 'g2'])
  expect(next.families[familyId].parentGroupId).toBe(m2.newGroupId)
})
