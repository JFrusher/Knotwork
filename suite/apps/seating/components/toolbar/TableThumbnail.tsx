import type { ReactElement } from 'react'
import { tablePath } from '@/lib/tables/shapes'
import { getTableType } from '../../utils/tableTypes'
import { getTableGeometry, type TableShapeSource } from '../../utils/seatPositions'

/**
 * Schematic SVG of a table type, derived from the real seat geometry so the
 * thumbnail always matches the table it creates. Used in the palette, the drag
 * preview, and the table inspector's type selector.
 */
export default function TableThumbnail({
  size = 30,
  seatColour = 'var(--accent)',
  ...of
}: ({ type: string; table?: undefined } | { table: TableShapeSource; type?: undefined }) & {
  size?: number
  seatColour?: string
}) {
  const resolved = of.table || { type: of.type, capacity: Math.min(getTableType(of.type).defaultCapacity, 8) }
  const def = getTableType(resolved.type)
  const geom = getTableGeometry(resolved)

  let minX = -geom.width / 2
  let maxX = geom.width / 2
  let minY = -geom.height / 2
  let maxY = geom.height / 2
  const dot = 4
  geom.seats.forEach((s) => {
    minX = Math.min(minX, s.x - dot)
    maxX = Math.max(maxX, s.x + dot)
    minY = Math.min(minY, s.y - dot)
    maxY = Math.max(maxY, s.y + dot)
  })
  const bw = maxX - minX
  const bh = maxY - minY

  let shape: ReactElement
  if (geom.shape === 'circle') {
    shape = <circle cx={0} cy={0} r={geom.radius} />
  } else if (geom.shape === 'oval') {
    shape = <ellipse cx={0} cy={0} rx={geom.width / 2} ry={geom.height / 2} />
  } else if (geom.shape === 'arc') {
    shape = <path d={tablePath(geom)} />
  } else if (geom.shape === 'rect') {
    shape = (
      <rect
        x={-geom.width / 2}
        y={-geom.height / 2}
        width={geom.width}
        height={geom.height}
        rx={geom.rounded ? 14 : 6}
      />
    )
  } else {
    shape = <path d={`M ${-geom.radius} ${geom.cy} A ${geom.radius} ${geom.radius} 0 0 1 ${geom.radius} ${geom.cy} Z`} />
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`${minX} ${minY} ${bw} ${bh}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g fill={def.distinctColour ? def.distinctColour : 'var(--surface-subtle)'} fillOpacity={def.distinctColour ? 0.35 : 1} stroke="var(--ink-soft)" strokeWidth={1.5}>
        {shape}
      </g>
      <g fill={seatColour}>
        {geom.seats.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={dot} />
        ))}
      </g>
    </svg>
  )
}
