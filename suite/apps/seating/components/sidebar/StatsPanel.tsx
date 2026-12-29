import { useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { dietaryLabel, dietaryMeta, dietaryNeeds } from '@/lib/model/dietary'
import { isComing } from '@/lib/model/slices'
import { fillColour } from '../../utils/seatPositions'
import styles from './StatsPanel.module.css'
import { useEveningOnly } from '@/lib/rsvp/useEveningOnly'
import { AskVenue } from '@/components/venues/AskVenue'

export default function StatsPanel() {
  const guests = useStore((s) => s.guests)
  const tables = useStore((s) => s.tables)
  const select = useStore((s) => s.select)
  const evening = useEveningOnly()

  const stats = useMemo(() => {
    const list = Object.values(guests)
    const total = list.length
    const seated = list.filter((g) => g.assignedTableId).length
    // Someone who declined needs neither a seat nor a meal.
    const coming = list.filter((g) => isComing(g) && !evening.has(g.id))
    const diet: Record<string, number> = {}
    coming.forEach((g) => {
      for (const key of dietaryNeeds(g)) diet[key] = (diet[key] || 0) + 1
    })
    const dietEntries = Object.entries(diet).sort((a, b) => b[1] - a[1])
    const tableList = Object.values(tables).sort((a, b) =>
      String(a.label).localeCompare(String(b.label), undefined, { numeric: true })
    )
    return {
      total,
      seated,
      declined: list.filter((g) => !isComing(g)).length,
      evening: list.filter((g) => isComing(g) && evening.has(g.id)).length,
      unassigned: coming.filter((g) => !g.assignedTableId).length,
      dietEntries,
      maxDiet: Math.max(1, ...dietEntries.map((e) => e[1])),
      tableList,
    }
  }, [guests, tables, evening])

  return (
    <div data-tour="seating.overview" className={styles.panel}>
      <header className={styles.header}>
        <h2 className={styles.title}>Overview</h2>
      </header>

      <div className={styles.numbers}>
        <div className={styles.stat}>
          <span className={styles.value}>{stats.total}</span>
          <span className={styles.statLabel}>Guests</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.value}>{stats.seated}</span>
          <span className={styles.statLabel}>Seated</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.value}>{stats.unassigned}</span>
          <span className={styles.statLabel}>Unseated</span>
        </div>
      </div>
      {stats.declined > 0 ? <p className={styles.sectionLabel}>{stats.declined} not coming</p> : null}
      {stats.evening > 0 ? <p className={styles.sectionLabel}>{stats.evening} evening only</p> : null}

      {stats.dietEntries.length > 0 && (
        <section className={styles.section}>
          <p className={styles.sectionLabel}>Dietary</p>
          <div className={styles.bars}>
            {stats.dietEntries.map(([key, count]) => (
              <div key={key} className={styles.barRow}>
                <span className={styles.barName}>
                  <span
                    className={styles.dot}
                    style={{ background: dietaryMeta(key)?.colour || 'var(--ink-muted)' }}
                  />
                  {dietaryLabel(key)}
                </span>
                <span className={styles.track}>
                  <span
                    className={styles.fill}
                    style={{
                      width: `${(count / stats.maxDiet) * 100}%`,
                      background: dietaryMeta(key)?.colour || 'var(--ink-muted)',
                    }}
                  />
                </span>
                <span className={styles.barCount}>{count}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {stats.tableList.length > 0 && (
        <section className={styles.section}>
          <p className={styles.sectionLabel}>Table fill</p>
          <div className={styles.tables}>
            {stats.tableList.map((t) => {
              const seated = (t.assignedGuestIds || []).filter(Boolean).length
              const ratio = t.capacity ? seated / t.capacity : 0
              return (
                <button
                  key={t.id}
                  type="button"
                  className={styles.tableRow}
                  onClick={() => select('table', t.id)}
                >
                  <span className={styles.tableName}>{t.label}</span>
                  <span className={styles.track}>
                    <span
                      className={styles.fill}
                      style={{
                        width: `${Math.min(ratio, 1) * 100}%`,
                        background: fillColour(ratio),
                      }}
                    />
                  </span>
                  <span className={styles.tableCount}>
                    {seated}/{t.capacity}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {stats.total === 0 && (
        <p className={styles.empty}>Import your guest list to see live counts here.</p>
      )}
      <AskVenue className={styles.ask} />
    </div>
  )
}
