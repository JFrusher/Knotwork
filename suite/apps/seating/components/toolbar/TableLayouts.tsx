import { Popover } from '@/components/ui/Popover'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { hiddenToolIds } from '@/lib/model/toolbox'
import { useStore } from '../../store/useStore'
import { viewportCentre } from '../../utils/canvasCoords'
import { LAYOUTS } from '../../utils/tableLayouts'

/** Part of the Tables work, so it shows with that tool. */
export default function TableLayouts() {
  const addLayout = useStore((s) => s.addLayout)
  const shown = useKnotworkStore((s) => !hiddenToolIds(s.doc).has('tables'))
  if (!shown) return null
  return (
    <Popover
      label="Table layouts"
      buttonClassName="whitespace-nowrap rounded border border-charcoal/15 bg-parchment px-2.5 py-1.5 text-sm text-charcoal hover:border-gold"
    >
      {LAYOUTS.map((name) => (
        <button
          key={name}
          type="button"
          data-closes
          onClick={() => {
            const centre = viewportCentre()
            addLayout(name, centre.x, centre.y)
          }}
          className="block w-full rounded px-2.5 py-2 text-left text-sm text-charcoal hover:bg-stone"
        >
          {name}
        </button>
      ))}
    </Popover>
  )
}
