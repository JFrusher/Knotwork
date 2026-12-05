import { useSay } from '@/lib/words/useWords'
import clsx from 'clsx'
import styles from './ColorPicker.module.css'

const SWATCHES = [
  '#7B6FA0',
  '#4A7C59',
  '#C07C2A',
  '#5C7E9E',
  '#A6576A',
  '#7C6F5B',
  '#5E8A7C',
  '#9E6B4A',
]

/** A colour, or — only where `allowClear` offers it — none. */
type Choice =
  | { allowClear: true; onChange: (colour: string | null) => void }
  | { allowClear?: false; onChange: (colour: string) => void }

export default function ColorPicker({
  value,
  presets = SWATCHES,
  allowCustom = true,
  ...choice
}: Choice & {
  value: string | null | undefined
  presets?: string[]
  allowCustom?: boolean
}) {
  const say = useSay()
  const { onChange } = choice
  return (
    <div className={styles.picker}>
      {choice.allowClear && (
        <button
          type="button"
          className={clsx(styles.swatch, styles.clear, !value && styles.active)}
          onClick={() => choice.onChange(null)}
          aria-label={say('No colour')}
          title={say('No colour')}
        />
      )}
      {presets.map((c) => (
        <button
          key={c}
          type="button"
          className={clsx(styles.swatch, value === c && styles.active)}
          style={{ background: c }}
          onClick={() => onChange(c)}
          aria-label={say(`Colour ${c}`)}
        />
      ))}
      {allowCustom && (
        <input
          type="color"
          className={styles.custom}
          value={value || '#7C6F5B'}
          onChange={(e) => onChange(e.target.value)}
          aria-label={say('Custom colour')}
        />
      )}
    </div>
  )
}
