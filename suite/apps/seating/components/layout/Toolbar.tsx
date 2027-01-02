import { Popover } from '@/components/ui/Popover'
import { useStore } from '../../store/useStore'
import { useWarnings } from '../../store/warningsContext'
import IconButton from '../ui/IconButton'
import Button from '../ui/Button'
import { useCharis } from '@/components/charis/useCharis'
import { useAllow } from '@/lib/assistant/useAllow'
import { mayDo } from '@/lib/assistant/allow'
import { ToolUndo } from '@/components/shell/ToolUndo'
import Icon from '../ui/Icon'
import TablePalette from '../toolbar/TablePalette'
import styles from './Toolbar.module.css'
import SittingBar from './SittingBar'
import { useViewed } from '../../store/sittingSource'
import { isRoomOnly, readSource } from '../../store/sliceBridge'

function WarningsButton() {
  const { list } = useWarnings()
  const openModal = useStore((s) => s.openModal)
  const count = list.length
  return (
    <button
      type="button"
      className={styles.warnBtn}
      onClick={() => openModal('warnings')}
      aria-label={`Warnings (${count})`}
      title="Warnings"
    >
      <Icon name="alert" size={18} />
      {count > 0 && <span className={styles.warnCount}>{count}</span>}
    </button>
  )
}

export default function Toolbar() {
  const openModal = useStore((s) => s.openModal)
  const togglePanel = useStore((s) => s.togglePanel)
  const allow = useAllow()
  // Charis seats the wedding itself, so she is only offered with the first sitting in view.
  const first = useViewed((s) => s.id) === null
  const roomOnly = isRoomOnly()

  return (
    <div className={styles.toolbar}>
      {/*
        * Unlike the other tools, this bar is not chrome: it holds the table
        * palette you drag a room out of, so it stays. Undo and redo went up
        * into the shell's header. There is no Save: the plan saves itself.
        */}
      {roomOnly ? (
        <div className={styles.group}>
          <IconButton icon="undo" label="Undo" onClick={() => readSource().undo()} />
          <IconButton icon="redo" label="Redo" onClick={() => readSource().redo()} />
        </div>
      ) : (
        <>
          <ToolUndo />
          <SittingBar />
        </>
      )}

      <div className={styles.center}>
        <TablePalette />
      </div>

      <div className={styles.right}>
        {!roomOnly && first && allow.level !== 'off' && mayDo(allow, 'seat-unseated') && (
          <Button variant="primary" size="sm" icon="users" onClick={() => {
              // The floor plan needs the room: with Charis docked beside it, the overview would hide half the tables.
              if (useStore.getState().panels.right) togglePanel('right')
              useCharis.getState().startSeating()
            }}>
            Seat with Charis
          </Button>
        )}
        {roomOnly ? null : (
          <>
            <WarningsButton />
            <span className={styles.divider} />
          </>
        )}
        <div className={styles.group}>
          {roomOnly ? null : (
            <>
              <IconButton
                icon="link"
                label="Seating rules"
                onClick={() => openModal('constraints')}
              />
              <IconButton icon="camera" label="Snapshots" onClick={() => openModal('snapshots')} />
            </>
          )}
          <IconButton icon="settings" label="Room settings" onClick={() => openModal('settings')} />
          {roomOnly ? null : <Popover
            align="end"
            label="Share & print"
            buttonClassName="whitespace-nowrap rounded border border-charcoal/15 px-2.5 py-1.5 text-sm text-charcoal hover:border-gold"
          >
            {([['print', 'Print & PDF'], ['share', 'Share my plan'], ['export', 'Export']] as const).map(([modal, label]) => (
              <button key={modal} type="button" data-closes onClick={() => openModal(modal)} className="block w-full rounded px-2.5 py-2 text-left text-sm text-charcoal hover:bg-stone">
                {label}
              </button>
            ))}
          </Popover>}
        </div>
        <span className={styles.divider} />
        <div className={styles.group}>
          {roomOnly ? null : (
            <IconButton
              icon="panel-left"
              label="Toggle guest panel"
              onClick={() => togglePanel('left')}
            />
          )}
          <IconButton
            icon="panel-right"
            label="Toggle details panel"
            onClick={() => togglePanel('right')}
          />
        </div>
      </div>
    </div>
  )
}
