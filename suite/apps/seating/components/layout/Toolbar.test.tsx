import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import Toolbar from './Toolbar'
import { WarningsProvider } from '../../store/warningsContext'
import { openPlan } from '../../test/openPlan'
import { useStore } from '../../store/useStore'
import { useCharis } from '@/components/charis/useCharis'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/seating' }))
afterEach(cleanup)

describe('Seat with Charis', () => {
  it('opens her docked beside the floor plan and gives the plan the room the overview took', () => {
    openPlan({ guests: {}, tables: {} } as never)
    expect(useStore.getState().panels.right).toBe(true)
    render(
      <WarningsProvider>
        <Toolbar />
      </WarningsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Seat with Charis/ }))
    expect(useStore.getState().panels.right).toBe(false)
    expect(useCharis.getState()).toMatchObject({ open: true, docked: true, guide: true })
  })
})
