import type { DragData } from '../../hooks/useCanvasDnd'
import { useStore } from '../../store/useStore'
import Icon from '../ui/Icon'
import {
  DEFAULT_PPU,
  deriveSizeUnits,
  getTableGeometry,
  type TableShapeSource,
} from '../../utils/seatPositions'
import { getTableType } from '../../utils/tableTypes'
import ChairNubs from './ChairNubs'
import { Shape } from './TableNode'
import styles from './DragPreview.module.css'

const THUMB_PX = 30

/**
 * The table itself, at the size it will have on the canvas, growing out of the
 * palette button under the pointer. What is carried is what lands.
 */
function PulledTable({ source }: { source: TableShapeSource }) {
  const ppu = useStore((s) => s.settings.pixelsPerUnit || DEFAULT_PPU)
  const zoom = useStore((s) => s.canvas.zoom || 1)
  const chairCm = useStore((s) => s.settings.chairSizeUnits || 45)
  const table = { ...source, sizeUnits: source.sizeUnits || deriveSizeUnits(source, ppu) }
  const geom = getTableGeometry(table, ppu)
  const { width: w, height: h } = geom
  return (
    <div
      className={styles.pulled}
      style={
        {
          width: w,
          height: h,
          '--zoom': zoom,
          '--from': THUMB_PX / Math.max(w, h),
        } as React.CSSProperties
      }
    >
      <ChairNubs seats={geom.seats} chairPx={chairCm * ppu} width={w} height={h} />
      <svg width={w} height={h} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} className={styles.pulledSvg}>
        <Shape geom={geom} fill="var(--surface-raised)" />
        <Shape geom={geom} fill="none" stroke="var(--border)" strokeWidth={1.5} />
      </svg>
    </div>
  )
}

/** The element that follows the cursor during a drag (rendered in DragOverlay). */
export default function DragPreview({ drag }: { drag: DragData | null }) {
  const guest = useStore((s) => (drag?.type === 'guest' ? s.guests[drag.guestId] : null))
  const guestFamily = useStore((s) => {
    const familyId = drag?.type === 'guest' ? s.guests[drag.guestId]?.familyId : null
    return familyId ? s.families[familyId] || null : null
  })
  const group = useStore((s) => (drag?.type === 'group' ? s.groups[drag.groupId] : null))
  const family = useStore((s) => (drag?.type === 'family' ? s.families[drag.familyId] : null))
  const preset = useStore((s) =>
    drag?.type === 'palette-preset'
      ? s.settings.customTablePresets.find((p) => p.id === drag.presetId)
      : null
  )

  if (!drag) return null

  if (drag.type === 'palette') {
    const type = getTableType(drag.tableType)
    return <PulledTable source={{ type: drag.tableType, capacity: type.defaultCapacity }} />
  }

  if (drag.type === 'palette-preset' && preset) {
    return (
      <PulledTable
        source={{
          type: preset.type,
          capacity: preset.capacity,
          sizeUnits: preset.sizeUnits ?? undefined,
          perSideSeats: preset.perSideSeats,
        }}
      />
    )
  }

  if (drag.type === 'guest' && guest) {
    return (
      <div className={styles.chip}>
        <Icon name="grip" size={14} className={styles.grip} />
        <span>{guest.fullName}</span>
        {guestFamily && (
          <span className={styles.familyTag}>
            <Icon name="link" size={11} />
            + {Math.max(guestFamily.memberIds.length - 1, 0)} family
          </span>
        )}
      </div>
    )
  }

  if (drag.type === 'family' && family) {
    return (
      <div className={styles.chip}>
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: family.colour,
            flex: 'none',
          }}
        />
        <span>
          Family: {family.name} ({family.memberIds.length})
        </span>
      </div>
    )
  }

  if (drag.type === 'group' && group) {
    return (
      <div className={styles.chip}>
        {group.colour ? (
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: group.colour,
              flex: 'none',
            }}
          />
        ) : (
          <Icon name="users" size={14} className={styles.grip} />
        )}
        <span>
          Group: {group.name} ({group.memberIds.length})
        </span>
      </div>
    )
  }

  return null
}
