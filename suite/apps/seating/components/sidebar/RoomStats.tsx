import { useStore } from '../../store/useStore'
import styles from './StatsPanel.module.css'

/** The overview of a room with nobody to seat: what is on the floor. */
export default function RoomStats() {
  const tables = useStore((s) => s.tables)
  const list = Object.values(tables)
  return (
    <div className={styles.panel}>
      <header className={styles.header}>
        <h2 className={styles.title}>Overview</h2>
      </header>
      <div className={styles.numbers}>
        <div className={styles.stat}>
          <span className={styles.value}>{list.length}</span>
          <span className={styles.statLabel}>Tables</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.value}>{list.reduce((sum, table) => sum + table.capacity, 0)}</span>
          <span className={styles.statLabel}>Seats</span>
        </div>
      </div>
      {list.length === 0 ? <p className={styles.empty}>Drag a table from the bar above onto the floor.</p> : null}
    </div>
  )
}
