import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { pinGuests, pinsWrite, unpinGuests } from '@/lib/seating/pins'
import { readSeatingBrief } from '@/lib/seating/brief'

/** The table a guest is pinned to, if any. */
export const usePinnedTable = (guestId: string): string | undefined =>
  useKnotworkStore((s) => readSeatingBrief(s.doc).pins[guestId])

function writePins(label: string, pins: Record<string, string>) {
  const { raw, setSlices } = useKnotworkStore.getState()
  setSlices([pinsWrite(raw, pins)], { label })
}

/** Pins a guest to their table. Returns why not, or null when done. */
export function pinGuest(guestId: string, tableId: string): string | null {
  const result = pinGuests(useKnotworkStore.getState().doc, [guestId], tableId)
  if (!result.ok) return result.reason
  writePins('Pinned a guest to a table', result.brief.pins)
  return null
}

export function unpinGuest(guestId: string) {
  writePins('Unpinned a guest', unpinGuests(useKnotworkStore.getState().doc, [guestId]).pins)
}
