import Link from 'next/link'
import { isRoomOnly } from '../../store/sliceBridge'
import clsx from 'clsx'
import type { Settings } from '../../store/types'
import { useStore } from '../../store/useStore'
import { DEFAULT_PPU } from '../../utils/seatPositions'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import f from '../sidebar/fields.module.css'
import styles from './SettingsModal.module.css'

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={clsx(styles.switch, checked && styles.switchOn)}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.knob} />
    </button>
  )
}

const GRID_STYLES: Array<Settings['gridStyle']> = ['dots', 'lines', 'off']

export default function SettingsModal() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const setActiveTool = useStore((s) => s.setActiveTool)
  const openModal = useStore((s) => s.openModal)
  const closeModal = useStore((s) => s.closeModal)

  const gridSize = settings.gridSize || 20
  const unitSystem = settings.unitSystem || 'metric'
  const ppu = settings.pixelsPerUnit || DEFAULT_PPU
  const scaleUnitCm = unitSystem === 'imperial' ? 30.48 : 100
  const scaleUnitLabel = unitSystem === 'imperial' ? '1 ft' : '1 m'

  return (
    <Modal
      title="Room settings"
      onClose={closeModal}
      footer={
        <Button variant="primary" onClick={closeModal}>
          Done
        </Button>
      }
    >
      <section className={styles.section}>
        <p className={styles.sectionLabel}>Canvas</p>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Snap tables to grid</span>
          <Switch
            checked={settings.gridSnap}
            onChange={(v) => updateSettings({ gridSnap: v })}
            label="Snap to grid"
          />
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Grid style</span>
          <div className={clsx(f.segmented, styles.segmentedNarrow)}>
            {GRID_STYLES.map((g) => (
              <button
                key={g}
                type="button"
                className={clsx(f.segment, settings.gridStyle === g && f.segmentActive)}
                onClick={() => updateSettings({ gridStyle: g })}
              >
                {g[0].toUpperCase() + g.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Grid size</span>
          <div className={styles.stepper}>
            <IconButton
              icon="minus"
              label="Smaller grid"
              size={26}
              iconSize={14}
              disabled={gridSize <= 10}
              onClick={() => updateSettings({ gridSize: Math.max(10, gridSize - 5) })}
            />
            <span className={styles.stepperValue}>{gridSize}px</span>
            <IconButton
              icon="plus"
              label="Larger grid"
              size={26}
              iconSize={14}
              disabled={gridSize >= 40}
              onClick={() => updateSettings({ gridSize: Math.min(40, gridSize + 5) })}
            />
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <p className={styles.sectionLabel}>Scale</p>

        <div className={styles.row}>
          <span className={styles.rowLabel}>
            Scale · {scaleUnitLabel} = {Math.round(scaleUnitCm * ppu)} px
          </span>
          <Button
            variant="secondary"
            icon="maximize"
            onClick={() => {
              setActiveTool('calibrate')
              closeModal()
            }}
          >
            Calibrate…
          </Button>
        </div>
      </section>

      {/* Rules are about guests, and Settings is the couple's page: a room on its own has neither. */}
      {isRoomOnly() ? null : (
        <section className={styles.sectionLast}>
          <Button variant="secondary" icon="users" fullWidth onClick={() => openModal('constraints')}>
            Manage seating rules
          </Button>
          <p className={styles.rowLabel}>
            Units, chairs, badges and colours are in <Link href="/settings?tab=tools" className="underline decoration-gold underline-offset-4">Settings</Link>.
          </p>
        </section>
      )}
    </Modal>
  )
}
