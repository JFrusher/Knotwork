import type { TableSetup } from "@/lib/model/types";
import { paletteOf, readStyle } from "@/lib/style/style";

const brightness = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + Number.parseInt(hex.slice(i, i + 2), 16), 0);

/**
 * The setup as it is drawn: a tablecloth and napkins nobody has coloured take
 * the couple's colours from Our style, and follow them if they change.
 */
export function inOurColours(setup: TableSetup, style: unknown): TableSetup {
  const ours = readStyle(style);
  if (!ours) return setup;
  const { ground, panel, line } = paletteOf(ours);
  return {
    ...setup,
    cloth: setup.cloth || (brightness(ground) < brightness(panel) ? ground : panel),
    place: setup.place.map((item) => (item.kind === "napkin" && !item.colour ? { ...item, colour: line } : item)),
  };
}
