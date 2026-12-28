import { Popover } from '@/components/ui/Popover'
import { useStore } from '../../store/useStore'
import { viewportCentre } from '../../utils/canvasCoords'
import { DEFAULT_PPU } from '../../utils/seatPositions'

/** A zone ready named and sized. Centimetres, as tables are; dx and dy keep the three from landing on each other. */
const EXTRAS = [
  { label: 'Dance floor', width: 500, height: 500, dx: 0, dy: 0, colour: '#D9CCE3' },
  { label: 'Bar', width: 300, height: 100, dx: -450, dy: 0, colour: '#D6C3A5' },
  { label: 'DJ booth', width: 200, height: 100, dx: 0, dy: -350, colour: '#C9D3DC' },
]

export default function RoomExtras() {
  const addZone = useStore((s) => s.addZone)
  const select = useStore((s) => s.select)
  const ppu = useStore((s) => s.settings.pixelsPerUnit || DEFAULT_PPU)

  const add = ({ label, width, height, dx, dy, colour }: (typeof EXTRAS)[number]) => {
    const centre = viewportCentre()
    const w = width * ppu
    const h = height * ppu
    const cmd = addZone({ label, colour, x: centre.x + dx * ppu - w / 2, y: centre.y + dy * ppu - h / 2, width: w, height: h })
    if (cmd?.meta?.newZoneId) select('zone', cmd.meta.newZoneId)
  }

  return (
    <Popover
      label="Bar & dancing"
      buttonClassName="whitespace-nowrap rounded border border-charcoal/15 bg-parchment px-2.5 py-1.5 text-sm text-charcoal hover:border-gold"
    >
      {EXTRAS.map((extra) => (
        <button key={extra.label} type="button" data-closes onClick={() => add(extra)} className="block w-full rounded px-2.5 py-2 text-left text-sm text-charcoal hover:bg-stone">
          Add a {extra.label === 'DJ booth' ? extra.label : extra.label.toLowerCase()}
        </button>
      ))}
    </Popover>
  )
}
