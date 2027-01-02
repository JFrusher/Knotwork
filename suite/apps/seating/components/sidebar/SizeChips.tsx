import { useSource } from '../../store/sliceBridge'
import { hiddenToolIds } from '@/lib/model/toolbox'
import type { SizeUnits, Table } from '../../store/types'
import { DEFAULT_PPU, getTableGeometry } from '../../utils/seatPositions'
import styles from './TableInspector.module.css'

// The sizes hire firms list, in cm. Rounds by diameter; trestles are 2 ft 6 wide.
const ROUNDS = [[3, 91], [4, 122], [5, 152], [6, 183], [7, 213]] as const
const TRESTLES = [[4, 122], [6, 183], [8, 244]] as const

/** Pick a table's size by name. Part of the Tables work, so it shows with that tool. */
export default function SizeChips({ table, size, onPick }: { table: Table; size: SizeUnits; onPick: (size: SizeUnits) => void }) {
  const shown = useSource((s) => !hiddenToolIds(s.doc).has('tables'))
  // A half-round or a sweetheart is not hired by these names.
  if (!shown || size.shape === 'half-circle' || size.shape === 'oval' || size.shape === 'arc' || table.type === 'sweetheart' || table.type === 'square') return null
  const choices: Array<[number, SizeUnits]> =
    size.shape === 'rect'
      ? TRESTLES.map(([ft, width]) => [ft, { shape: 'rect', width, height: 76 }])
      : ROUNDS.map(([ft, diameter]) => [ft, { shape: 'circle', diameter }])
  // Judged at the default scale, where chair spacing is true to life: calibrating to a photo changes
  // the drawing's scale, not how many people a table holds.
  const fits = (choice: SizeUnits) => {
    const drawn = getTableGeometry({ ...table, sizeUnits: choice }, DEFAULT_PPU)
    return choice.shape === 'rect'
      ? drawn.width <= choice.width * DEFAULT_PPU + 1 && drawn.height <= choice.height * DEFAULT_PPU + 1
      : 'diameter' in choice && drawn.radius * 2 <= choice.diameter * DEFAULT_PPU + 1
  }
  // Within a centimetre: 5 ft typed in is 152.4.
  const near = (a: number, b: number) => Math.abs(a - b) < 1
  const same = (choice: SizeUnits) =>
    choice.shape === 'rect'
      ? size.shape === 'rect' && near(choice.width, size.width) && near(choice.height, size.height)
      : 'diameter' in choice && 'diameter' in size && near(choice.diameter, size.diameter)
  return (
    <div className={styles.dimRow} role="group" aria-label="Standard sizes">
      {choices.map(([ft, choice]) => (
        <button
          key={ft}
          type="button"
          className={styles.sizeChip}
          aria-pressed={same(choice)}
          disabled={!fits(choice)}
          onClick={() => onPick(choice)}
        >
          {ft} ft
        </button>
      ))}
      {choices.every(([, choice]) => fits(choice)) ? null : <p className={styles.sizeNote}>Greyed sizes are too small for {table.capacity} seats.</p>}
    </div>
  )
}
