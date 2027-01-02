import { afterEach, expect, test, vi } from 'vitest'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { useStore } from './useStore'
import { roomSource } from './roomSource'
import { isRoomOnly, readSource, resetSource, setSource } from './sliceBridge'

afterEach(() => resetSource())

test('a room with no wedding is drawn in, undone and reported, and the wedding is not touched', () => {
  const before = useKnotworkStore.getState().raw
  const saved = vi.fn()
  setSource(roomSource(undefined, saved))
  expect(isRoomOnly()).toBe(true)

  useStore.getState().addTable({ type: 'round', x: 100, y: 100 })
  expect(Object.keys(useStore.getState().tables)).toHaveLength(1)
  expect(Object.keys(saved.mock.lastCall![0].tables)).toHaveLength(1)

  readSource().undo()
  expect(useStore.getState().tables).toEqual({})
  expect(saved.mock.lastCall![0].tables).toEqual({})
  readSource().redo()
  expect(Object.keys(useStore.getState().tables)).toHaveLength(1)

  expect(useKnotworkStore.getState().raw).toBe(before)
  resetSource()
  expect(isRoomOnly()).toBe(false)
})
