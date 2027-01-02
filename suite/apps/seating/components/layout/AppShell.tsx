import clsx from 'clsx'
import { isRoomOnly } from '../../store/sliceBridge'
import { useStore } from '../../store/useStore'
import Toolbar from './Toolbar'
import GuestPanel from '../guestPanel/GuestPanel'
import RoomCanvas from '../canvas/RoomCanvas'
import RightSidebar from '../sidebar/RightSidebar'
import ErrorBoundary from '../ui/ErrorBoundary'
import Petals from './Petals'
import styles from './AppShell.module.css'

// Renders straight away: Seating is shown only once the wedding has been read
// (`WhenDocumentReady`), and its plan is the wedding's from the first frame,
// so there is no blank moment to cover with a skeleton (ux-audit #A6).
export default function AppShell() {
  const panels = useStore((s) => s.panels)

  return (
    <div className={styles.shell}>
      <Petals />
      <ErrorBoundary label="The toolbar hit a snag">
        <Toolbar />
      </ErrorBoundary>
      <div className={styles.body}>
        {isRoomOnly() ? null : (
          <aside
            aria-label="Guests"
            className={clsx('panel-dark', styles.left, !panels.left && styles.collapsedLeft)}
          >
            <ErrorBoundary label="The guest panel hit a snag">
              <GuestPanel />
            </ErrorBoundary>
          </aside>
        )}

        <div className={styles.center}>
          <ErrorBoundary label="The canvas hit a snag">
            <RoomCanvas />
          </ErrorBoundary>
        </div>

        <aside
          aria-label="Details"
          className={clsx(styles.right, !panels.right && styles.collapsedRight)}
        >
          <ErrorBoundary label="The inspector hit a snag">
            <RightSidebar />
          </ErrorBoundary>
        </aside>
      </div>
    </div>
  )
}
