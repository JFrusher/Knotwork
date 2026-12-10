/**
 * Edits to the room itself: its spaces, the doors and openings on their walls,
 * and pillars. The room is a single object holding a `spaces` array, so these
 * patch the whole room. Split from `actions.ts`; the creators are bound into
 * the store from there.
 */
import { makeId } from '../utils/ids'
import type { Action, Plan, Space, WallElement } from './types'

// ── room spaces (multi-room) ─────────────────────────────────────────────────
// The room is a single object holding a `spaces` array, so these actions patch
// the whole room (mirroring RESIZE_ROOM). Live move/resize/vertex-drag use
// updateRoom for smooth feedback and dispatch the final command on pointer-up.

const SPACE_COLOURS = ['#FAF8F5', '#F3EFEA', '#EEF3F1', '#F1EEF5', '#F5EFEA']

export const addSpace =
  (
    space: {
      shape?: Space['shape']
      vertices?: Array<{ x: number; y: number }>
      width?: number
      height?: number
      label?: string
      x?: number
      y?: number
      backgroundColour?: string
    } = {}
  ): Action =>
  (plan) => {
    const room = plan.room
    const count = (room.spaces || []).length
    const common = {
      id: makeId('space'),
      label: space.label || `Space ${count + 1}`,
      x: Math.round(space.x || 0),
      y: Math.round(space.y || 0),
      backgroundColour: space.backgroundColour || SPACE_COLOURS[count % SPACE_COLOURS.length],
    }
    const sp: Space =
      space.shape === 'polygon'
        ? { ...common, shape: 'polygon', vertices: space.vertices || [] }
        : { ...common, shape: 'rect', width: space.width || 400, height: space.height || 300 }
    return {
      type: 'ADD_SPACE',
      label: 'Add space',
      payload: { room: { ...room, spaces: [...(room.spaces || []), sp] } },
      meta: { newSpaceId: sp.id },
    }
  }

export const removeSpace =
  (id: string): Action =>
  (plan) => {
    const room = plan.room
    const spaces = room.spaces || []
    if (spaces.length <= 1 || !spaces.some((s) => s.id === id)) return null // keep at least one
    // Doors and openings on that space's walls go with it.
    const wallElements: Record<string, WallElement | null> = {}
    Object.entries(plan.wallElements || {}).forEach(([wid, we]) => {
      wallElements[wid] = we?.spaceId === id ? null : we
    })
    return {
      type: 'REMOVE_SPACE',
      label: 'Remove space',
      payload: {
        room: {
          ...room,
          spaces: spaces.filter((s) => s.id !== id),
          joins: (room.joins || []).filter((j) => j.a !== id && j.b !== id),
        },
        wallElements,
      },
    }
  }

const patchSpace =
  (type: string, label: string) =>
  (id: string, patch: Partial<Space>): Action =>
  (plan) => {
    const spaces = plan.room.spaces || []
    if (!spaces.some((s) => s.id === id)) return null
    return {
      type,
      label,
      payload: { room: { ...plan.room, spaces: spaces.map((s) => (s.id === id ? ({ ...s, ...patch } as Space) : s)) } },
    }
  }

export const renameSpace = patchSpace('RENAME_SPACE', 'Rename space')
export const recolourSpace = patchSpace('RECOLOUR_SPACE', 'Recolour space')
export const resizeSpace = patchSpace('RESIZE_SPACE', 'Resize space')

/** The room as a drag of a space left it, as one step. */
export const editRoom =
  (room: Plan['room']): Action =>
  () => ({ type: 'EDIT_SPACE', label: 'Edit space', payload: { room } })

// Toggle a join between two spaces (open boundary so they read as one floor).
export const joinSpaces =
  (a: string, b: string): Action =>
  (plan) => {
    if (a === b) return null
    const joins = plan.room.joins || []
    const same = (j: { a: string; b: string }) => (j.a === a && j.b === b) || (j.a === b && j.b === a)
    const exists = joins.some(same)
    return {
      type: exists ? 'UNJOIN_SPACES' : 'JOIN_SPACES',
      label: exists ? 'Separate spaces' : 'Join spaces',
      payload: { room: { ...plan.room, joins: exists ? joins.filter((j) => !same(j)) : [...joins, { a, b }] } },
    }
  }

// ── wall elements (doors, openings on space walls) ───────────────────────────

export const addWallElement =
  ({
    spaceId,
    wallIndex,
    position,
    type,
    widthUnits,
    swingInward = true,
    swingSide = 'left',
  }: Omit<WallElement, 'id' | 'swingInward' | 'swingSide'> & Partial<Pick<WallElement, 'swingInward' | 'swingSide'>>): Action =>
  () => {
    const id = makeId('we')
    const we: WallElement = { id, spaceId, wallIndex, position, type, widthUnits, swingInward, swingSide }
    return { type: 'ADD_WALL_ELEMENT', label: `Add ${type}`, payload: { wallElements: { [id]: we } } }
  }

export const removeWallElement =
  (id: string): Action =>
  (plan) =>
    plan.wallElements[id]
      ? { type: 'REMOVE_WALL_ELEMENT', label: 'Remove wall element', payload: { wallElements: { [id]: null } } }
      : null

export const updateWallElement =
  (id: string, patch: Partial<WallElement>): Action =>
  (plan) => {
    const we = plan.wallElements[id]
    if (!we) return null
    return { type: 'UPDATE_WALL_ELEMENT', label: 'Update wall element', payload: { wallElements: { [id]: { ...we, ...patch } } } }
  }

// ── pillars ──────────────────────────────────────────────────────────────────

export const addPillar =
  ({ x, y, radiusUnits = 15 }: { x: number; y: number; radiusUnits?: number }): Action =>
  () => {
    const id = makeId('pillar')
    return {
      type: 'ADD_PILLAR',
      label: 'Add pillar',
      payload: { pillars: { [id]: { id, x: Math.round(x), y: Math.round(y), radiusUnits } } },
    }
  }

export const movePillar =
  (id: string, x: number, y: number): Action =>
  (plan) => {
    const pillar = plan.pillars[id]
    if (!pillar) return null
    return { type: 'MOVE_PILLAR', label: 'Move pillar', payload: { pillars: { [id]: { ...pillar, x: Math.round(x), y: Math.round(y) } } } }
  }

export const removePillar =
  (id: string): Action =>
  (plan) =>
    plan.pillars[id] ? { type: 'REMOVE_PILLAR', label: 'Remove pillar', payload: { pillars: { [id]: null } } } : null
