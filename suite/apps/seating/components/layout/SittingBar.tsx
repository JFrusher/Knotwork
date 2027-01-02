import { useEffect } from 'react'
import { useCharis } from '@/components/charis/useCharis'
import { useGuestImport } from '@/components/shell/guestImportPanel'
import { makeId } from '../../utils/ids'
import { addSitting, removeSitting, renameSitting, showSitting, useSittings, useViewed } from '../../store/sittingSource'
import { useStore } from '../../store/useStore'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import styles from './Toolbar.module.css'

/** Which sitting the room shows, for lunch and dinner in different places with the same people. */
export default function SittingBar() {
  const viewed = useViewed((s) => s.id)
  const openModal = useStore((s) => s.openModal)
  const sittings = useSittings()
  const current = sittings.find(([id]) => id === viewed)
  // Charis and the guest import read and write the first sitting, so that is the one shown while either is open.
  const charis = useCharis((s) => s.open)
  const importing = useGuestImport((s) => s.open)
  const held = charis ? 'Charis' : importing ? 'the import' : null
  useEffect(() => {
    if (viewed && held) showSitting(null)
  }, [viewed, held])

  return (
    <div className={styles.group}>
      {sittings.length > 0 && (
        <select aria-label="Sitting" disabled={held !== null} value={viewed ?? ''} onChange={(e) => showSitting(e.target.value || null)}>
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
            onBlur={(e) => {
              const name = e.target.value.trim()
              // Every sheet and card calls the sitting by this, so it cannot be left empty.
              if (!name) e.target.value = current[1]
              else if (name !== current[1]) renameSitting(current[0], name)
            }}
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
      {held && sittings.length > 0 && <span className={styles.sittingNote}>Close {held} to see other sittings</span>}
      <Button variant="ghost" size="sm" disabled={held !== null} onClick={() => addSitting(makeId('sitting'))} title="Another room and seats for the same guests, such as dinner">
        Add a sitting
      </Button>
    </div>
  )
}
