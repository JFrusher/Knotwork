import { useState, useRef, useEffect, memo, type PointerEvent as ReactPointerEvent, type SVGAttributes, type CSSProperties } from 'react'
import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import type { Table } from '../../store/types'
import { useStore } from '../../store/useStore'
import {
  getTableGeometry,
  getAdaptedSeatsForDrag,
  tableBox,
  fillColour,
  DEFAULT_PPU,
  SEAT_OFFSET,
  SEAT_RADIUS,
  type AdaptedSeats,
  type NeighbourBox,
  type Seat,
  type TableGeometry,
} from '../../utils/seatPositions'
import { getTableType } from '../../utils/tableTypes'
import { computeSnap, buildContainers, type Container } from '../../utils/alignmentSnap'
import SeatSlot from './SeatSlot'
import TableGuestBox from './TableGuestBox'
import { isRoomOnly } from '../../store/sliceBridge'
import { getTableGridLayout } from '../../utils/tableGrid'
import { pickTableLabels } from '../../utils/guestFilters'
import ChairNubs from './ChairNubs'
import TableHandles from './TableHandles'
import ContextMenu, { useContextMenu, type MenuItem } from '../ui/ContextMenu'
import Icon from '../ui/Icon'
import { useTableWarnings } from '../../store/warningsContext'
import { tableTitle } from '@/lib/seating/summary'
import { tablePath } from '@/lib/tables/shapes'
import styles from './TableNode.module.css'
import { useShallow } from 'zustand/react/shallow'
import { useCharis } from '@/components/charis/useCharis'

const RING_PAD = 7

/** Another table, as the one being dragged snaps to it and moves its chairs. */
type Neighbour = NeighbourBox & { id: string; tableObj: Table }

export function Shape({
  geom,
  inflate = 0,
  ...props
}: SVGAttributes<SVGElement> & { geom: TableGeometry; inflate?: number }) {
  if (geom.shape === 'circle') {
    return <circle cx={0} cy={0} r={geom.radius + inflate} {...props} />
  }
  if (geom.shape === 'oval') {
    return <ellipse cx={0} cy={0} rx={geom.width / 2 + inflate} ry={geom.height / 2 + inflate} {...props} />
  }
  if (geom.shape === 'rect') {
    const w = geom.width + inflate * 2
    const h = geom.height + inflate * 2
    const rx = geom.rounded ? 18 : 7
    return <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={rx} ry={rx} {...props} />
  }
  if (geom.shape === 'arc') {
    return <path d={tablePath({ ...geom, radius: geom.radius + inflate, inner: Math.max(0, geom.inner! - inflate) })} {...props} />
  }
  // half-circle
  const r = geom.radius + inflate
  return <path d={`M ${-r} ${geom.cy} A ${r} ${r} 0 0 1 ${r} ${geom.cy} Z`} {...props} />
}

function TableNodeBase({
  tableId,
  screenToCanvas,
}: {
  tableId: string
  screenToCanvas: (clientX: number, clientY: number) => { x: number; y: number }
}) {
  const table = useStore((s) => s.tables[tableId])
  const isSelected = useStore(
    (s) => s.selection.type === 'table' && s.selection.id === tableId
  )
  const gridSnap = useStore((s) => s.settings.gridSnap)
  const gridSize = useStore((s) => s.settings.gridSize || 20)
  const snapAlign = useStore((s) => s.settings.snapAlign ?? true)
  const ppu = useStore((s) => s.settings.pixelsPerUnit || DEFAULT_PPU)
  const showChairs = useStore((s) => s.settings.showChairs ?? true)
  const chairCm = useStore((s) => s.settings.chairSizeUnits || 45)

  const select = useStore((s) => s.select)
  const moveTable = useStore((s) => s.moveTable)
  const moveTables = useStore((s) => s.moveTables)
  const patchEntityLive = useStore((s) => s.patchEntityLive)
  const setDragGuides = useStore((s) => s.setDragGuides)
  const setNeighbourDragAdaptations = useStore((s) => s.setNeighbourDragAdaptations)
  const neighbourAdaptedSeats = useStore((s) => s.neighbourDragAdaptations[tableId] ?? null)
  const renameTable = useStore((s) => s.renameTable)
  const duplicateTable = useStore((s) => s.duplicateTable)
  const removeTable = useStore((s) => s.removeTable)
  const setSeatMode = useStore((s) => s.setSeatMode)
  const openModal = useStore((s) => s.openModal)

  // Who Charis is offering to seat here, while her plan is on show.
  const incoming = useCharis(useShallow((s) => Object.values(s.preview).flatMap((lit) => lit?.[tableId] ?? [])))
  // Where this table comes in the plan, so the lit tables arrive one after another.
  const order = useCharis((s) => Object.values(s.preview).flatMap((lit) => Object.keys(lit ?? {})).indexOf(tableId))
  const people = useStore((s) => s.guests)
  const families = useStore((s) => s.families)
  const subgroups = useStore((s) => s.subgroups)
  const groups = useStore((s) => s.groups)
  const warnings = useTableWarnings(tableId)
  const { menu, openAt, close } = useContextMenu()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // Only this table's guests, so an edit elsewhere doesn't re-render every table.
  const seatedGuests = useStore(
    useShallow((s) => (s.tables[tableId]?.assignedGuestIds ?? []).map((id) => (id ? s.guests[id] : undefined)))
  )
  const movedRef = useRef(false)
  const [adaptedSeats, setAdaptedSeats] = useState<Seat[] | null>(null)
  const adaptationPatchRef = useRef<AdaptedSeats['patch'] | null>(null)
  const neighbourPatchesRef = useRef<Record<string, AdaptedSeats['patch']> | null>(null)

  const { setNodeRef, isOver, active } = useDroppable({
    id: `table_${tableId}`,
    data: { type: 'table', tableId },
  })

  // A beat each time someone is seated here: a ring that spreads and fades,
  // and a gold sweep once the table is full. Not on first draw: only on a rise.
  const seatedNow = table ? (table.assignedGuestIds || []).filter(Boolean).length : 0
  const lastSeated = useRef(seatedNow)
  const [beat, setBeat] = useState({ n: 0, full: false })
  useEffect(() => {
    if (seatedNow > lastSeated.current) {
      setBeat((b) => ({ n: b.n + 1, full: seatedNow >= (table?.capacity ?? Infinity) }))
    }
    lastSeated.current = seatedNow
  }, [seatedNow, table?.capacity])

  if (!table) return null

  const def = getTableType(table.type)
  const geom = getTableGeometry(table, ppu)
  const seated = (table.assignedGuestIds || []).filter(Boolean).length
  const capacity = table.capacity
  const ratio = capacity ? seated / capacity : 0
  const isFull = seated >= capacity
  const W = geom.width
  const H = geom.height
  const rot = table.rotation || 0
  const roomOnly = isRoomOnly()
  // Seats to fill and the names in them are for seating people: a room on its own shows chairs and a count.
  const seatMode = !roomOnly && table.seatMode === 'seat'

  // The label now sits ABOVE the table shape. Clear the chair nubs / seat slots
  // that overflow the node above the top edge, so the number never overlaps a
  // chair (which looked bad on long top tables). No chairs → a small gap.
  const chairsShown = seatMode || showChairs
  const labelClear =
    (chairsShown ? SEAT_OFFSET + Math.max(SEAT_RADIUS, (chairCm * ppu) / 2) : 0) + 6

  // In 'table' mode, show a grid of name boxes (one per seated guest + an empty
  // box per open seat) sized to fit *inside* the table shape, so it's easy to
  // see who's roughly at each table at a glance. The grid scales to fill the
  // interior; labels drop to initials when boxes get too small (see
  // TableGuestBox). getTableGridLayout returns null when the table is too small
  // for a grid — then we fall back to the plain count.
  const grid = seatMode || roomOnly ? null : getTableGridLayout(table, geom)
  const assignedIds = grid ? seatedGuests.filter((g) => !!g).map((g) => g!.id) : []
  const emptyCount = grid ? Math.max(0, capacity - assignedIds.length) : 0
  const labels = grid
    ? pickTableLabels(seatedGuests.filter((g) => !!g), grid.charsPerLine, grid.maxLines)
    : []

  const dragType = active?.data?.current?.type
  const guestDragOver = isOver && (dragType === 'guest' || dragType === 'group')
  const ringColour = guestDragOver
    ? isFull
      ? 'var(--danger)'
      : 'var(--ok)'
    : isSelected
      ? 'var(--accent)'
      : null

  const tint = table.colour || def.distinctColour || null

  const handlePointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || editing) return
    e.stopPropagation()
    const start = screenToCanvas(e.clientX, e.clientY)
    const orig = useStore.getState().tables[tableId]
    movedRef.current = false

    // Snapshot the static snap inputs once at drag start: this table's
    // half-extents, every other table's box, and the wall rectangles.
    const state = useStore.getState()
    const moving = tableBox(orig, ppu)
    // A half circle's box is not centred on the table's own point.
    const off = { x: moving.cx - orig.x, y: moving.cy - orig.y }
    const ctx: { hw: number; hh: number; tables: Neighbour[]; containers: Container[] } = {
      hw: moving.hw,
      hh: moving.hh,
      tables: Object.values(state.tables)
        .filter((t) => t.id !== tableId)
        .map((t) => ({ id: t.id, ...tableBox(t, ppu), tableObj: t })),
      containers: buildContainers(state.room),
    }

    const onMove = (ev: PointerEvent) => {
      const p = screenToCanvas(ev.clientX, ev.clientY)
      if (!movedRef.current && Math.abs(p.x - start.x) + Math.abs(p.y - start.y) > 2) {
        movedRef.current = true
      }
      let nx = orig.x + (p.x - start.x)
      let ny = orig.y + (p.y - start.y)

      // Alignment snapping (Alt momentarily bypasses it). Each axis that aligns
      // overrides grid snap; the other axis still falls back to the grid.
      let snappedX = false
      let snappedY = false
      if (snapAlign && !ev.altKey) {
        const zoom = useStore.getState().canvas.zoom || 1
        const res = computeSnap({
          moving: { cx: nx + off.x, cy: ny + off.y, hw: ctx.hw, hh: ctx.hh },
          tables: ctx.tables,
          containers: ctx.containers,
          threshold: 8 / zoom,
        })
        if (res.x != null) {
          nx = res.x - off.x
          snappedX = true
        }
        if (res.y != null) {
          ny = res.y - off.y
          snappedY = true
        }
        setDragGuides(res.guides)
      } else {
        setDragGuides([])
      }

      if (gridSnap) {
        if (!snappedX) nx = Math.round(nx / gridSize) * gridSize
        if (!snappedY) ny = Math.round(ny / gridSize) * gridSize
      }
      const nx_ = Math.round(nx)
      const ny_ = Math.round(ny)
      patchEntityLive('tables', tableId, { x: nx_, y: ny_ })

      // Chair collision: adapt seats away from neighbouring tables.
      if (seatMode || showChairs) {
        const adaptation = getAdaptedSeatsForDrag(
          { ...orig, x: nx_, y: ny_ },
          ppu,
          ctx.tables
        )
        setAdaptedSeats(adaptation?.seats ?? null)
        adaptationPatchRef.current = adaptation?.patch ?? null

        // Mirror: adapt each static table's chairs away from all interacting bodies
        // (the dragged table + every other static table), so 3+ simultaneous
        // interactions are handled correctly.
        const draggedBox = { id: tableId, cx: nx_ + off.x, cy: ny_ + off.y, hw: ctx.hw, hh: ctx.hh }
        const newNeighbourAdaptations: Record<string, Seat[]> = {}
        const newNeighbourPatches: Record<string, AdaptedSeats['patch']> = {}
        for (const entry of ctx.tables) {
          const neighbours = [draggedBox, ...ctx.tables.filter(t => t.id !== entry.id)]
          const na = getAdaptedSeatsForDrag(entry.tableObj, ppu, neighbours)
          if (na?.seats) newNeighbourAdaptations[entry.id] = na.seats
          if (na?.patch) newNeighbourPatches[entry.id] = na.patch
        }
        setNeighbourDragAdaptations(newNeighbourAdaptations)
        neighbourPatchesRef.current = newNeighbourPatches
      }
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setDragGuides([])
      setAdaptedSeats(null)
      setNeighbourDragAdaptations({})
      if (movedRef.current) {
        const state = useStore.getState()
        const finalTable = state.tables[tableId]
        const adaptPatch = adaptationPatchRef.current
        adaptationPatchRef.current = null
        const nPatches = neighbourPatchesRef.current || {}
        neighbourPatchesRef.current = null

        // The table where it was dropped, and the chairs moved out of the
        // way, on it and on its neighbours: one step.
        const tablesPayload: Record<string, Table> = { [tableId]: { ...finalTable, ...(adaptPatch || {}) } }
        for (const [nId, patch] of Object.entries(nPatches)) {
          const nCurrent = state.tables[nId]
          if (nCurrent) tablesPayload[nId] = { ...nCurrent, ...patch }
        }

        moveTables(tablesPayload)
      } else {
        neighbourPatchesRef.current = null
        select('table', tableId)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startRename = () => {
    setDraft(table.label)
    setEditing(true)
    requestAnimationFrame(() => inputRef.current?.select())
  }
  const commitRename = () => {
    const v = draft.trim()
    if (v) renameTable(tableId, v)
    setEditing(false)
  }

  const menuItems: MenuItem[] = [
    { label: 'Rename', icon: 'edit', onClick: startRename },
    { label: 'Duplicate', icon: 'copy', hint: '⌘D', onClick: () => duplicateTable(tableId) },
    ...(roomOnly
      ? []
      : [
          {
            label: table.seatMode === 'seat' ? 'Switch to table mode' : 'Switch to seat mode',
            icon: 'users' as const,
            onClick: () => setSeatMode(tableId, table.seatMode === 'seat' ? 'table' : 'seat'),
          },
        ]),
    { label: 'Edit details', icon: 'settings', onClick: () => select('table', tableId) },
    { separator: true },
    {
      label: 'Delete table',
      icon: 'trash',
      danger: true,
      onClick: () =>
        openModal('confirm', {
          title: 'Delete table?',
          message: roomOnly
            ? `"${table.label}" will be removed.`
            : `"${table.label}" will be removed and its ${seated} seated ${
                seated === 1 ? 'guest' : 'guests'
              } returned to the waiting list.`,
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: () => removeTable(tableId),
        }),
    },
  ]

  return (
    <div
      ref={setNodeRef}
      data-charis={`table:${tableId}`}
      className={clsx(styles.node, isSelected && styles.selected, guestDragOver && styles.dragOver)}
      style={{
        left: table.x,
        top: table.y,
        width: W,
        height: H,
        transform: `translate(-50%, -50%) rotate(${rot}deg)`,
      }}
      data-canvas-item
      onPointerDown={handlePointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation()
        startRename()
      }}
      onContextMenu={openAt}
    >
      <svg
        className={styles.svg}
        width={W}
        height={H}
        viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}
      >
        <Shape geom={geom} fill={tint || 'var(--surface-raised)'} fillOpacity={tint ? 0.22 : 1} />
        <Shape geom={geom} fill="none" stroke="var(--border)" strokeWidth={1.5} />
        {seated > 0 && (
          <Shape
            geom={geom}
            fill="none"
            stroke={fillColour(ratio)}
            strokeWidth={3}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.min(ratio, 1) * 100} 100`}
            transform={geom.shape === 'circle' ? 'rotate(-90)' : undefined}
          />
        )}
        {ringColour && (
          <Shape geom={geom} inflate={RING_PAD} fill="none" stroke={ringColour} strokeWidth={2} />
        )}
        {beat.n > 0 && (
          <Shape
            key={beat.n}
            geom={geom}
            fill="none"
            stroke="#D4AF37"
            strokeWidth={beat.full ? 3.5 : 2.5}
            pathLength={1}
            className={beat.full ? styles.fullSweep : styles.seatedPulse}
            onAnimationEnd={() => setBeat((b) => ({ ...b, n: 0 }))}
          />
        )}
        {incoming.length > 0 && (
          <>
            <Shape geom={geom} inflate={RING_PAD} fill="rgb(212 175 55 / 0.14)" stroke="none" className={styles.charisWash} style={{ '--i': order } as CSSProperties} />
            <Shape geom={geom} inflate={RING_PAD + 3} fill="none" stroke="#D4AF37" strokeWidth={3} pathLength={1} className={styles.charisRing} style={{ '--i': order } as CSSProperties} />
          </>
        )}
      </svg>

      {/* The table's control, beside the guests rather than around them: a button's
          name must hold the text inside it, and the names seated here are not its name.
          Reachable from the keyboard: Enter or Space selects the table and opens its
          panel; the arrow keys move it one grid step. */}
      <button
        type="button"
        className={styles.hit}
        aria-label={roomOnly ? `${table.label}, ${capacity} seats` : `${table.label}, ${seated} of ${capacity} seats taken`}
        aria-pressed={isSelected}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            select('table', tableId)
            return
          }
          const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
          const step = steps[e.key]
          if (!step) return
          e.preventDefault()
          moveTable(tableId, table.x + step[0] * gridSize, table.y + step[1] * gridSize)
        }}
      />

      {incoming.length > 0 && (
        <span
          className={styles.charisBadge}
          style={{ transform: `translate(-50%, -50%) rotate(${-rot}deg)`, '--i': order } as CSSProperties}
          tabIndex={0}
          aria-label={`Charis would seat ${incoming.length} here: ${tableTitle(incoming, { guests: people, families, subgroups, groups })}`}
        >
          <span className={styles.charisBadgeInner} style={{ '--w': `${Math.abs(W * Math.cos((rot * Math.PI) / 180)) + Math.abs(H * Math.sin((rot * Math.PI) / 180))}px` } as CSSProperties}>{tableTitle(incoming, { guests: people, families, subgroups, groups })}</span>
          <span className={styles.charisCard} role="tooltip">
            <strong>{tableTitle(incoming, { guests: people, families, subgroups, groups })}</strong>
            <ul>
              {incoming.slice(0, 12).map((id) => (
                <li key={id}>{people[id]?.fullName || 'A guest'}</li>
              ))}
            </ul>
            {incoming.length > 12 && <span>+{incoming.length - 12} more</span>}
          </span>
        </span>
      )}

      {(showChairs || seatMode) && (
        <ChairNubs
          seats={adaptedSeats || neighbourAdaptedSeats || geom.seats}
          chairPx={chairCm * ppu}
          width={W}
          height={H}
        />
      )}

      {(seatMode || !grid) && (
        <span
          className={styles.count}
          style={{ transform: `translate(-50%, -50%) rotate(${-rot}deg)` }}
        >
          {roomOnly ? capacity : `${seated}/${capacity}`}
        </span>
      )}

      {grid && (
        <div
          className={styles.grid}
          data-canvas-item
          style={{
            width: grid.width,
            height: grid.height,
            gap: grid.gap,
            transform: `translate(-50%, -50%) translateY(${grid.offsetY}px) rotate(${-rot}deg)`,
          }}
        >
          {grid.hasHeader && (
            <span className={styles.gridCount}>
              {seated}/{capacity}
            </span>
          )}
          <div
            className={styles.gridBoxes}
            style={{
              gridTemplateColumns: `repeat(${grid.cols}, 1fr)`,
              gridTemplateRows: `repeat(${grid.rows}, 1fr)`,
              gap: grid.gap,
            }}
          >
            {assignedIds.map((gid, i) => (
              <TableGuestBox
                key={gid}
                tableId={tableId}
                guestId={gid}
                label={labels[i]}
                fontPx={grid.fontPx}
              />
            ))}
            {Array.from({ length: emptyCount }).map((_, i) => (
              <div
                key={`empty_${i}`}
                className={clsx(styles.emptyBox, guestDragOver && !isFull && styles.emptyBoxActive)}
              />
            ))}
          </div>
        </div>
      )}

      {editing ? (
        <input
          ref={inputRef}
          className={styles.labelInput}
          style={{ marginBottom: labelClear, transform: `translateX(-50%) rotate(${-rot}deg)` }}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            if (e.key === 'Escape') setEditing(false)
          }}
        />
      ) : (
        <span
          className={styles.label}
          style={{ marginBottom: labelClear, transform: `translateX(-50%) rotate(${-rot}deg)` }}
        >
          {table.label}
        </span>
      )}

      {guestDragOver && isFull && <span className={styles.fullBadge}>Full</span>}

      {warnings.length > 0 && (
        <span
          className={styles.warnBadge}
          title={warnings.map((w) => w.message).join('\n')}
        >
          <Icon name="alert" size={12} />
        </span>
      )}

      {seatMode &&
        geom.seats.map((s, i) => {
          const seats = adaptedSeats || neighbourAdaptedSeats
          const pos = seats?.[i] ?? s
          return (
            <SeatSlot
              key={i}
              tableId={tableId}
              index={i}
              x={pos.x}
              y={pos.y}
              rotation={rot}
              occupantId={table.assignedGuestIds[i] || null}
            />
          )
        })}

      {isSelected && !editing && <TableHandles tableId={tableId} width={W} height={H} />}

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={close} />}
    </div>
  )
}

const TableNode = memo(TableNodeBase)
export default TableNode
