import { useSay } from '@/lib/words/useWords'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { useStore } from '../../store/useStore'
import { DEFAULT_PPU } from '../../utils/seatPositions'
import { toDisplay, parseDisplay, sizeProblem } from '../../utils/units'
import IconButton from '../ui/IconButton'
import Button from '../ui/Button'
import ColorPicker from '../ui/ColorPicker'
import TextField from './TextField'
import f from './fields.module.css'
import styles from './TableInspector.module.css'

/**
 * Inspector for a selected floor space (room). Mirrors TableInspector: rename,
 * numeric width/height (rectangles only — polygons resize by dragging vertices),
 * colour and delete. Sizes are stored as canvas px; we display/parse them in the
 * user's real-world units via `px = cm * pixelsPerUnit`, the same convention
 * tables use.
 */
export default function SpaceInspector({ spaceId }: { spaceId: string }) {
  const say = useSay()
  const space = useStore((s) => (s.room.spaces || []).find((sp) => sp.id === spaceId))
  // The venue's rooms, named once in Settings, offered as names for what is drawn.
  const rooms = useKnotworkStore((s) => s.doc.event.rooms)
  const spaceCount = useStore((s) => (s.room.spaces || []).length)
  const renameSpace = useStore((s) => s.renameSpace)
  const recolourSpace = useStore((s) => s.recolourSpace)
  const resizeSpace = useStore((s) => s.resizeSpace)
  const removeSpace = useStore((s) => s.removeSpace)
  const clearSelection = useStore((s) => s.clearSelection)
  const unitSystem = useStore((s) => s.settings.unitSystem || 'metric')
  const ppu = useStore((s) => s.settings.pixelsPerUnit || DEFAULT_PPU)

  if (!space) return null
  const dim = (px: number) => toDisplay(px / ppu, unitSystem).label
  const onDim = (key: 'width' | 'height') => (v: string) =>
    resizeSpace(spaceId, { [key]: Math.max(80, Math.round(parseDisplay(v, unitSystem)! * ppu)) })
  const invalidSize = (v: string) => sizeProblem(v, unitSystem)

  return (
    <div className={styles.inspector}>
      <header className={styles.header}>
        <span className={f.label}>Space</span>
        <IconButton icon="x" label="Close" size={32} iconSize={15} onClick={clearSelection} />
      </header>

      <div className={f.group}>
        <TextField
          className={f.input}
          value={space.label}
          onCommit={(v) => renameSpace(spaceId, { label: v.trim() })}
          invalid={(v) => (v.trim() ? null : 'A space needs a name')}
          aria-label="Space name"
          list="venue-rooms"
        />
        <datalist id="venue-rooms">
          {rooms.filter((room) => room.trim()).map((room) => (
            <option key={room} value={room.trim()} />
          ))}
        </datalist>
      </div>

      {space.shape === 'rect' ? (
        <div className={f.group}>
          <span className={f.label}>Size</span>
          <div className={styles.dimRow}>
            <TextField
              className={f.input}
              value={dim(space.width)}
              onCommit={onDim('width')}
              invalid={invalidSize}
              aria-label="Width"
            />
            <span className={styles.dimX}>×</span>
            <TextField
              className={f.input}
              value={dim(space.height)}
              onCommit={onDim('height')}
              invalid={invalidSize}
              aria-label="Height"
            />
          </div>
        </div>
      ) : (
        <div className={f.group}>
          <span className={f.label}>Shape</span>
          <p className={styles.emptySeated}>
            Drag the vertices on the canvas to reshape this space.
          </p>
        </div>
      )}

      <div className={f.group}>
        <span className={f.label}>{say('Background colour')}</span>
        <ColorPicker
          value={space.backgroundColour}
          onChange={(c) => recolourSpace(spaceId, { backgroundColour: c })}
        />
      </div>

      {spaceCount > 1 && (
        <div className={styles.footer}>
          <Button variant="ghost" icon="trash" fullWidth onClick={() => removeSpace(spaceId)}>
            Delete space
          </Button>
        </div>
      )}
    </div>
  )
}
