import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import SizeChips from './SizeChips'
import { openPlan } from '../../test/openPlan'
import type { SizeUnits, Table } from '../../store/types'

const table = (type: string, capacity: number) => ({ id: 't', label: 'T', type, capacity, assignedGuestIds: [] }) as unknown as Table
const show = (shown: string[]) => useKnotworkStore.setState((s) => ({ doc: { ...s.doc, tools: { shown } } as never }))
const chips = (type: string, capacity: number, size: SizeUnits) => render(<SizeChips table={table(type, capacity)} size={size} onPick={() => {}} />)
const chip = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

beforeEach(() => {
  // A plan calibrated to a photo of the room: fewer pixels to the centimetre than the default.
  openPlan({ tables: {}, settings: { pixelsPerUnit: 0.4 } } as never)
  show(['seating', 'tables'])
})

describe('hire sizes', () => {
  it('lets eight sit at a 5 ft round however the room is calibrated, and says why a 3 ft one is off', () => {
    chips('round', 8, { shape: 'circle', diameter: 180 })
    expect(chip('5 ft').disabled).toBe(false)
    expect(chip('3 ft').disabled).toBe(true)
    expect(screen.getByText('Greyed sizes are too small for 8 seats.')).toBeTruthy()
  })

  it('marks the size typed in feet', () => {
    chips('round', 8, { shape: 'circle', diameter: 152.4 })
    expect(chip('5 ft').getAttribute('aria-pressed')).toBe('true')
  })

  it('offers trestles for a long table', () => {
    chips('banquet', 6, { shape: 'rect', width: 183, height: 76 })
    expect(chip('6 ft').getAttribute('aria-pressed')).toBe('true')
    // Three a side need more than a 4 ft top.
    expect(chip('4 ft').disabled).toBe(true)
  })

  it('offers a square table no trestle sizes', () => {
    chips('square', 8, { shape: 'rect', width: 150, height: 150 })
    expect(screen.queryByRole('group', { name: 'Standard sizes' })).toBeNull()
  })

  it('is not there without the Tables tool', () => {
    show(['seating'])
    chips('round', 8, { shape: 'circle', diameter: 180 })
    expect(screen.queryByRole('group', { name: 'Standard sizes' })).toBeNull()
  })
})
