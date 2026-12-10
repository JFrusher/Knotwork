import { describe, expect, it } from 'vitest'
import { shareSvg } from './shareImage'
import type { Guest, Table } from '../store/types'

const guest = { id: 'g1', firstName: 'Maud', lastName: 'Fox', fullName: 'Maud Fox' } as Guest
const table = {
  id: 't1',
  label: 'Maud & Co <b>',
  type: 'round',
  x: 200,
  y: 200,
  rotation: 0,
  capacity: 8,
  seatMode: 'seat',
  assignedGuestIds: ['g1'],
} as Table
const plan = { guests: { g1: guest }, tables: { t1: table } }

describe('shareSvg', () => {
  it('names no guest, and not even the table, by default', () => {
    const svg = shareSvg(plan, 'tables')
    expect(svg).not.toMatch(/Maud|Fox/)
    expect(svg).toContain('Table 1')
    expect(svg).toContain('1 of 8')
    expect(svg).toContain('Made with Knotwork')
  })

  it('shows initials only when asked', () => {
    const svg = shareSvg(plan, 'initials')
    expect(svg).toContain('>MF<')
    expect(svg).not.toContain('Fox')
    expect(svg).toContain('Maud &amp; Co &lt;b&gt;')
  })

  it('shows names when asked', () => {
    expect(shareSvg(plan, 'names')).toContain('Maud Fox')
  })
})
