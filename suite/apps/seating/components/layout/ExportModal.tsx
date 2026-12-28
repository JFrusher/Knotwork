import { useStore } from '../../store/useStore'
import Modal from '../ui/Modal'
import Icon from '../ui/Icon'
import { exportCsv } from '../../utils/exportCsv'
import { exportReportCsv } from '../../utils/exportReports'
import styles from './ExportModal.module.css'
import { useEveningOnly } from '@/lib/rsvp/useEveningOnly'

/**
 * Sheets for the people who need the room but not the app, such as the
 * caterer. A copy of the whole wedding is the backup in the Data panel, so
 * there is no plan file of Seating's own to export or import here.
 */
export default function ExportModal() {
  const closeModal = useStore((s) => s.closeModal)
  const eveningOnly = useEveningOnly()

  const handleCsv = () => {
    const s = useStore.getState()
    exportCsv({ ...s, eveningOnly }, s.meta.weddingName)
    closeModal()
  }
  const handleReport = () => {
    const s = useStore.getState()
    exportReportCsv({ ...s, eveningOnly }, s.meta.weddingName)
    closeModal()
  }

  return (
    <Modal title="Export" size="sm" onClose={closeModal}>
      <div className={styles.options}>
        <button type="button" className={styles.option} onClick={handleCsv}>
          <Icon name="download" size={20} className={styles.icon} />
          <span className={styles.label}>Table assignments (CSV)</span>
          <span className={styles.desc}>
            A caterer-friendly sheet of who&rsquo;s at each table.
          </span>
        </button>
        <button type="button" className={styles.option} onClick={handleReport}>
          <Icon name="download" size={20} className={styles.icon} />
          <span className={styles.label}>Dietary &amp; headcount report (CSV)</span>
          <span className={styles.desc}>
            Dietary totals and a per-table summary for caterers.
          </span>
        </button>
      </div>
    </Modal>
  )
}
