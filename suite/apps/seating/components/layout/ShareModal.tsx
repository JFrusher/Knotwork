import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useStore } from '../../store/useStore'
import Modal from '../ui/Modal'
import { shareSvg, svgToPng, type SharePrivacy } from '../../utils/shareImage'
import { reportError } from '@/lib/sentry/report'

const CHOICES: Array<{ value: SharePrivacy; label: string; desc: string }> = [
  { value: 'tables', label: 'Tables only', desc: 'Numbered tables and how full they are. No names.' },
  { value: 'initials', label: 'Initials', desc: 'Table names as you wrote them, and each guest as their initials.' },
  { value: 'names', label: 'Full names', desc: 'Table names and every guest by name.' },
]

/**
 * A picture of the plan to send to family or pin, made here on this device.
 * Nothing is uploaded. Guests' names are left off unless the couple choose them.
 */
export default function ShareModal() {
  const closeModal = useStore((s) => s.closeModal)
  const [privacy, setPrivacy] = useState<SharePrivacy>('tables')
  const [failed, setFailed] = useState(false)
  const svg = useMemo(() => shareSvg(useStore.getState(), privacy), [privacy])

  const download = async () => {
    try {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await svgToPng(svg))
      link.download = 'seating-plan.png'
      link.click()
      URL.revokeObjectURL(link.href)
      closeModal()
    } catch (cause) {
      reportError(cause, 'seating plan picture')
      setFailed(true)
    }
  }

  return (
    <Modal title="Share my plan" size="md" onClose={closeModal}>
      <fieldset>
        <legend>Show on the picture</legend>
        {CHOICES.map((c) => (
          <label key={c.value} style={{ display: 'block', marginTop: 8 }}>
            <input type="radio" name="privacy" checked={privacy === c.value} onChange={() => setPrivacy(c.value)} /> {c.label}
            <span style={{ display: 'block', marginLeft: 24, opacity: 0.7 }}>{c.desc}</span>
          </label>
        ))}
      </fieldset>
      <img
        alt="Preview of the seating plan picture"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
        style={{ width: '100%', marginTop: 16, border: '1px solid var(--border)' }}
      />
      <p style={{ marginTop: 16, opacity: 0.7 }}>
        Want guests to find their own table and seat? <Link href="/settings?tab=account#guest-link">Make a guest link</Link>.
      </p>
      {failed && <p role="alert">The picture could not be made. Try again.</p>}
      <button type="button" onClick={download} style={{ marginTop: 16 }}>
        Download picture (PNG)
      </button>
    </Modal>
  )
}
