import { describe, it, expect, beforeEach } from 'vitest'
import { render, fireEvent, act } from '@testing-library/react'
import RoomCanvas from './RoomCanvas'
import { useStore } from '../../store/useStore'
import { openPlan } from '../../test/openPlan'
import { useCharis } from '@/components/charis/useCharis'

const pointer = (type: string, x: number, y: number) =>
  act(() => {
    window.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y }))
  })

// A cancelled pointer (a system gesture, an interrupted touch) is not a
// release: the draft must go, and nothing it would have committed may happen.
describe('RoomCanvas drawing, when the pointer is cancelled', () => {
  beforeEach(() => {
    openPlan({})
  })

  it('drops a half-drawn zone and adds nothing', () => {
    useStore.setState({ activeTool: 'zone' })
    const { container } = render(<RoomCanvas />)
    const canvas = container.querySelector('[data-tour="seating.canvas"]')!

    fireEvent.pointerDown(canvas, { button: 0, clientX: 10, clientY: 10 })
    pointer('pointermove', 200, 200)
    expect(container.querySelector('[class*="draftZone"]')).not.toBeNull()

    pointer('pointercancel', 200, 200)
    expect(container.querySelector('[class*="draftZone"]')).toBeNull()

    // A release after the cancel belongs to no drag.
    pointer('pointerup', 200, 200)
    expect(Object.keys(useStore.getState().zones)).toHaveLength(0)
    expect(useStore.getState().activeTool).toBe('select')
  })

  it('drops a half-drawn calibration line and opens no dialog', () => {
    useStore.setState({ activeTool: 'calibrate' })
    const { container } = render(<RoomCanvas />)
    const canvas = container.querySelector('[data-tour="seating.canvas"]')!

    fireEvent.pointerDown(canvas, { button: 0, clientX: 10, clientY: 10 })
    pointer('pointermove', 200, 200)
    expect(container.querySelector('line[stroke-dasharray]')).not.toBeNull()

    pointer('pointercancel', 200, 200)
    expect(container.querySelector('line[stroke-dasharray]')).toBeNull()

    pointer('pointerup', 200, 200)
    expect(useStore.getState().modal).toBeNull()
    expect(useStore.getState().activeTool).toBe('select')
  })

  it('still adds a zone on an ordinary release', () => {
    useStore.setState({ activeTool: 'zone' })
    const { container } = render(<RoomCanvas />)
    const canvas = container.querySelector('[data-tour="seating.canvas"]')!

    fireEvent.pointerDown(canvas, { button: 0, clientX: 10, clientY: 10 })
    pointer('pointermove', 200, 200)
    pointer('pointerup', 200, 200)
    expect(Object.keys(useStore.getState().zones)).toHaveLength(1)
  })
})

// The room is on the floor like anything else: a zone is drawn over it, from
// a press on it, and the pointer says so (a crosshair, not the room's hand).
describe('RoomCanvas drawing a zone over a room', () => {
  beforeEach(() => {
    openPlan({})
    useStore.getState().addSpace({ x: 0, y: 0, width: 400, height: 300 })
    useStore.setState({ activeTool: 'zone' })
  })

  it('starts from a press on the room', () => {
    const { container } = render(<RoomCanvas />)
    const room = container.querySelector('rect[data-canvas-item]')!
    expect(room).not.toBeNull()

    fireEvent.pointerDown(room, { button: 0, clientX: 50, clientY: 50 })
    pointer('pointermove', 200, 200)
    expect(container.querySelector('[class*="draftZone"]')).not.toBeNull()
    pointer('pointerup', 200, 200)
    expect(Object.keys(useStore.getState().zones)).toHaveLength(1)
  })
})

// Charis's plan lights a table, names the company she would seat there, and
// lists the people in a box on hover.
describe('RoomCanvas, a table Charis would seat', () => {
  it('shows what the people are to each other, with the people listed', () => {
    openPlan({
      guests: {
        a: { id: 'a', firstName: 'Ann', lastName: 'Frusher', fullName: 'Ann Frusher', familyId: 'f1', rsvpStatus: 'confirmed' },
        b: { id: 'b', firstName: 'Bob', lastName: 'Frusher', fullName: 'Bob Frusher', familyId: 'f1', rsvpStatus: 'confirmed' },
      } as never,
      tables: { t1: { id: 't1', label: 'Table 1', type: 'round', x: 200, y: 200, capacity: 8, rotation: 0 } } as never,
      families: { f1: { id: 'f1', name: 'Frusher', colour: '#000', parentGroupId: null, parentSubgroupId: null, memberIds: ['a', 'b'] } },
    })
    useCharis.setState({ preview: { card: { t1: ['a', 'b'] } } })
    const { container } = render(<RoomCanvas />)
    const badge = container.querySelector('[class*="charisBadge"]')!
    expect(badge).not.toBeNull()
    expect(badge.textContent).toContain('The Frushers')
    expect(badge.textContent).toContain('Ann Frusher')
    expect(badge.textContent).toContain('Bob Frusher')
    useCharis.setState({ preview: {} })
  })
})

describe('RoomCanvas, dropping a dragged table', () => {
  const drag = (container: HTMLElement, label: string, midway?: () => void) => {
    const handle = container.querySelector(`[aria-label^="${label},"]`)!
    fireEvent.pointerDown(handle, { button: 0, clientX: 300, clientY: 300 })
    pointer('pointermove', 320, 300)
    if (midway) act(midway)
    pointer('pointermove', 300, 300)
    pointer('pointerup', 300, 300)
  }
  const freeDrag = { snapAlign: false, gridSnap: false }

  it('keeps a guest who was seated while the drag was going on', () => {
    const banquet = { type: 'banquet', rotation: 0, seatMode: 'seat', capacity: 6 }
    const guest = (id: string, i: number) => [id, { id, firstName: id, lastName: '', assignedTableId: i < 0 ? null : 't', assignedSeatId: i < 0 ? null : `seat_t_${i}` }]
    openPlan({
      settings: freeDrag as never,
      guests: Object.fromEntries([guest('a', 0), guest('b', 1), guest('c', 2), guest('d', 3), guest('f', 5), guest('g', -1)]),
      tables: {
        t: { ...banquet, id: 't', label: 'Moved', x: 200, y: 200, perSideSeats: { top: 3, bottom: 3, left: 0, right: 0 }, assignedGuestIds: ['a', 'b', 'c', 'd', null, 'f'] },
        above: { ...banquet, id: 'above', label: 'Above', x: 200, y: 120, assignedGuestIds: [] },
      } as never,
    })
    const { container } = render(<RoomCanvas />)
    drag(container, 'Moved', () => useStore.getState().assignGuest('g', 't', 4))
    const table = useStore.getState().tables.t
    expect(table.perSideSeats!.top).toBe(0)
    expect([...table.assignedGuestIds].sort()).toEqual(['a', 'b', 'c', 'd', 'f', 'g'])
    for (const [index, id] of table.assignedGuestIds.entries()) expect(useStore.getState().guests[id!].assignedSeatId).toBe(`seat_t_${index}`)
  })

  it('moves a neighbour’s chairs away from where a dragged half circle really is', () => {
    openPlan({
      settings: freeDrag as never,
      tables: {
        half: { id: 'half', label: 'Half', type: 'cabaret', capacity: 6, x: 0, y: 0, rotation: 45, assignedGuestIds: [] },
        rect: { id: 'rect', label: 'Rect', type: 'rect', capacity: 10, x: -180, y: 0, rotation: 0, assignedGuestIds: [] },
      } as never,
    })
    const { container } = render(<RoomCanvas />)
    drag(container, 'Half')
    expect(useStore.getState().tables.rect.perSideSeats).toEqual({ top: 5, bottom: 4, left: 1, right: 0 })
  })
})
