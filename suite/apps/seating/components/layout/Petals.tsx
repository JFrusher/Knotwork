import { useEffect, useRef, useState } from 'react'
import { isComing } from '@/lib/model/slices'
import { useStore } from '../../store/useStore'
import styles from './Petals.module.css'
import { useEveningOnly } from '@/lib/rsvp/useEveningOnly'

const COUNT = 36
const SHOWER_MS = 4800

/** Gold petals, once, when the last person who is coming is given a seat. */
export default function Petals() {
  const evening = useEveningOnly()
  const unseated = useStore((s) => Object.values(s.guests).filter((g) => isComing(g) && !evening.has(g.id) && !g.assignedTableId).length)
  // Who is coming, so that declining or removing the last unseated guest is not mistaken for seating them.
  const coming = useStore((s) => Object.values(s.guests).filter((g) => isComing(g) && !evening.has(g.id)).length)
  const last = useRef({ unseated, coming })
  const [shower, setShower] = useState(0)

  useEffect(() => {
    const finished = last.current.unseated > 0 && unseated === 0 && coming === last.current.coming
    last.current = { unseated, coming }
    if (!finished || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setShower((n) => n + 1)
  }, [unseated, coming])

  // Its own effect, so a change in the count cannot cancel the clean-up.
  useEffect(() => {
    if (!shower) return
    const done = setTimeout(() => setShower(0), SHOWER_MS)
    return () => clearTimeout(done)
  }, [shower])

  if (!shower) return null
  return (
    <div className={styles.shower} aria-hidden="true" key={shower}>
      {Array.from({ length: COUNT }, (_, i) => (
        <span
          key={i}
          className={styles.petal}
          style={{
            left: `${(i * 97) % 100}%`,
            animationDelay: `${(i % 9) * 0.12}s`,
            animationDuration: `${2.6 + (i % 5) * 0.35}s`,
            '--sway': `${((i * 37) % 120) - 60}px`,
            '--turn': `${180 + ((i * 53) % 360)}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
