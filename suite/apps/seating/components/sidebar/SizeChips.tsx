import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { hiddenToolIds } from '@/lib/model/toolbox'
import type { SizeUnits, Table } from '../../store/types'
import { getTableGeometry } from '../../utils/seatPositions'
import styles from './TableInspector.module.css'

// The sizes hire firms list, in cm. Rounds by diameter; trestles are 2 ft 6 wide.
const ROUNDS = [[3, 91], [4, 122], [5, 152], [6, 183], [7, 213]] as const
const TRESTLES = [[4, 122], [6, 183], [8, 244]] as const

/** Pick a table's size by name. Part of the Tables work, so it shows with that tool. */
export default function SizeChips({ table, size, ppu, onPick }: { table: Table; size: SizeUnits; ppu: number; onPick: (size: SizeUnits) => void }) {
  const shown = useKnotworkStore((s) => !hiddenToolIds(s.doc).has('tables'))
  // A half-round or a sweetheart is not hired by these names.
  if (!shown || size.shape === 'half-circle' || table.type === 'sweetheart') return null
  const choices: Array<[number, SizeUnits]> =
    size.shape === 'rect'
      ? TRESTLES.map(([ft, width]) => [ft, { shape: 'rect', width, height: 76 }])
      : ROUNDS.map(([ft, diameter]) => [ft, { shape: 'circle', diameter }])
  return (
    <div className={styles.dimRow} role="group" aria-label="Standard sizes">
      {choices.map(([ft, choice]) => {
        // The drawing never lets chairs overlap, so a size too small for them would not be that size.
        const drawn = getTableGeometry({ ...table, sizeUnits: choice }, ppu)
        const fits =
          choice.shape === 'rect'
            ? drawn.width <= choice.width * ppu + 1 && drawn.height <= choice.height * ppu + 1
            : drawn.radius * 2 <= choice.diameter * ppu + 1
        return (
          <button
            key={ft}
            type="button"
            className={styles.sizeChip}
            aria-pressed={JSON.stringify(choice) === JSON.stringify(size)}
            disabled={!fits}
            title={fits ? undefined : `Too small for ${table.capacity} seats`}
            onClick={() => onPick(choice)}
          >
            {ft} ft
          </button>
        )
      })}
    </div>
  )
}
