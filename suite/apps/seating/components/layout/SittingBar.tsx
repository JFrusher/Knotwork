import { useShallow } from 'zustand/react/shallow'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { readSittings } from '@/lib/seating/sittings'
import { makeId } from '../../utils/ids'
import { addSitting, removeSitting, renameSitting, showSitting, useViewed } from '../../store/sittingSource'
import { useStore } from '../../store/useStore'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import styles from './Toolbar.module.css'

/** Which sitting the room shows, for lunch and dinner in different places with the same people. */
export default function SittingBar() {
  const viewed = useViewed((s) => s.id)
  const openModal = useStore((s) => s.openModal)
  const names = useKnotworkStore(useShallow((s) => readSittings(s.doc).map((sitting) => `${sitting.id}\n${sitting.name}`)))
  const sittings = names.map((entry) => entry.split('\n') as [string, string])
  const current = sittings.find(([id]) => id === viewed)

  return (
    <div className={styles.group}>
      {sittings.length > 0 && (
        <select aria-label="Sitting" value={viewed ?? ''} onChange={(e) => showSitting(e.target.value || null)}>
          <option value="">First sitting</option>
          {sittings.map(([id, name]) => (
            <option key={id} value={id}>
              {name || 'Unnamed sitting'}
            </option>
          ))}
        </select>
      )}
      {current && (
        <>
          {/* Saved on leaving the box, so a name is one step of undo. */}
          <input
            key={current.join()}
            aria-label="Sitting name"
            defaultValue={current[1]}
            size={10}
            maxLength={40}
            onBlur={(e) => e.target.value.trim() !== current[1] && renameSitting(current[0], e.target.value.trim())}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <IconButton
            icon="trash"
            label="Remove this sitting"
            onClick={() =>
              openModal('confirm', {
                title: 'Remove this sitting?',
                message: `The room and seats of "${current[1]}" will be removed. Your guests and the other sittings stay.`,
                confirmLabel: 'Remove',
                danger: true,
                onConfirm: () => removeSitting(current[0]),
              })
            }
          />
        </>
      )}
      <Button variant="ghost" size="sm" onClick={() => addSitting(makeId('sitting'))} title="Another room and seats for the same guests, such as dinner">
        Add a sitting
      </Button>
    </div>
  )
}
