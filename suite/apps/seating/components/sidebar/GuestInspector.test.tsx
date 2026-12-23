import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import GuestInspector from './GuestInspector'
import userEvent from '@testing-library/user-event'
import { openPlan } from '../../test/openPlan'
import { useStore } from '../../store/useStore'
import { newGuest } from '@/lib/model/factories'
import type { Guest } from '../../store/types'

const guest = (id: string, where: Partial<Guest>): Guest =>
  ({ ...newGuest({ id, firstName: 'Ada', lastName: 'Okafor', rsvpStatus: 'confirmed' }), fullName: 'Ada Okafor', assignedSeatId: null, ...where }) as Guest

describe('GuestInspector', () => {
  const plan = (at: object) =>
    openPlan({
      guests: { g1: guest('g1', at) },
      groups: { grp: { id: 'grp', name: 'Work', colour: '#000', memberIds: ['g1'] } },
      subgroups: { sub: { id: 'sub', name: 'Analysts', colour: '#000', parentGroupId: 'grp', memberIds: ['g1'] } },
      families: { fam: { id: 'fam', name: 'Okafor', colour: '#000', parentGroupId: 'grp', parentSubgroupId: 'sub', memberIds: [] } },
    })
  const choice = () => screen.getByRole('combobox', { name: 'Group or family' })

  it('shows the closest place a guest is in, with what it sits in', () => {
    plan({ groupId: 'grp', subgroupId: 'sub', familyId: 'fam' })
    render(<GuestInspector guestId="g1" />)
    expect(choice()).toHaveDisplayValue('Work › Analysts › Okafor')
  })

  it('puts a guest in a new group, taking their family with them', async () => {
    plan({ groupId: 'grp', subgroupId: 'sub', familyId: 'fam' })
    render(<GuestInspector guestId="g1" />)
    await userEvent.setup().selectOptions(choice(), '+ New group…')
    expect(choice()).toHaveDisplayValue('New group › Okafor')
    expect(useStore.getState().guests.g1).toMatchObject({ subgroupId: null, familyId: 'fam' })
    expect(useStore.getState().groups.grp.memberIds).toEqual([])
  })

  it('moves a guest into a subgroup, a family and out again, without dragging', async () => {
    plan({})
    render(<GuestInspector guestId="g1" />)
    const user = userEvent.setup()
    await user.selectOptions(choice(), 'Work › Analysts')
    expect(useStore.getState().guests.g1).toMatchObject({ groupId: 'grp', subgroupId: 'sub', familyId: null })
    await user.selectOptions(choice(), 'Work › Analysts › Okafor')
    expect(useStore.getState().guests.g1.familyId).toBe('fam')
    await user.selectOptions(choice(), 'None')
    expect(useStore.getState().guests.g1).toMatchObject({ groupId: null, subgroupId: null, familyId: null })
    expect(useStore.getState().families.fam.memberIds).toEqual([])
  })
})

describe('seating one member of a family on their own', () => {
  const family = () => {
    openPlan({
      guests: { g1: guest('g1', { familyId: 'fam' }), g2: { ...guest('g2', { familyId: 'fam' }), fullName: 'Bola Okafor' } },
      families: { fam: { id: 'fam', name: 'Okafor', colour: '#000', parentGroupId: null, parentSubgroupId: null, memberIds: ['g1', 'g2'] } },
    })
    const st = useStore.getState()
    const t1 = st.addTable({ type: 'round', x: 100, y: 100 })!.meta!.newTableId as string
    st.assignGuest('g1', t1)
    st.assignGuest('g2', t1)
    return { t2: st.addTable({ type: 'round', x: 400, y: 100 })!.meta!.newTableId as string, t1 }
  }

  it('moves only that guest, and says so beside the choice', async () => {
    const { t1, t2 } = family()
    render(<GuestInspector guestId="g1" />)
    const choice = screen.getByRole('combobox', { name: 'Seat on their own' })
    expect(choice).toHaveAccessibleDescription('Moves Ada Okafor alone. Dragging moves the whole Okafor family.')
    await userEvent.setup().selectOptions(choice, t2)
    expect(useStore.getState().guests.g1.assignedTableId).toBe(t2)
    expect(useStore.getState().guests.g2.assignedTableId).toBe(t1)
  })
})
