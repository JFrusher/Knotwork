import qrcode from "qrcode-generator";

/** The clear border a reader needs round a code, in modules. */
export const QUIET_MODULES = 4;

/**
 * A QR code as one filled path, in module units, with its quiet zone in the
 * view: vector, so it prints sharp at any size and is drawn by the icon
 * pipeline both renderers already have.
 *
 * Text goes in as UTF-8 bytes. The library's own conversion keeps only the
 * low byte of each character, which turns anything past Latin-1 into a
 * different string that still scans.
 *
 * `level` is how much of the code can be covered and still read: "M" about 15%,
 * "H" about 30%, which a code with something in its middle needs.
 */
export function qrPath(text: string, level: "M" | "H" = "M"): QrPath {
  const key = `${level}${text}`;
  const known = built.get(key);
  if (known) return known;
  if (built.size >= MAX_CACHED_CODES) built.clear();
  const path = buildQrPath(text, level);
  built.set(key, path);
  return path;
}

type QrPath = { pathD: string; view: { x: number; y: number; w: number; h: number } };

/**
 * Choosing a code's mask is the costly part, and a card is redrawn on every
 * frame of a drag, once per card on the sheet.
 *
 * shortcut: cleared whole at 2000 codes, upgrade to an LRU if a clear ever shows in a profile.
 */
const built = new Map<string, QrPath>();
const MAX_CACHED_CODES = 2000;

function buildQrPath(text: string, level: "M" | "H"): QrPath {
  const code = qrcode(0, level);
  code.addData(String.fromCharCode(...new TextEncoder().encode(text)), "Byte");
  code.make();
  const size = code.getModuleCount();

  // One rectangle per run of dark modules along a row: a fraction of the
  // path a square per module would make.
  const parts: string[] = [];
  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!code.isDark(row, col)) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < size && code.isDark(row, col)) col += 1;
      parts.push(`M${start} ${row}h${col - start}v1h${start - col}z`);
    }
  }
  return {
    pathD: parts.join(""),
    view: { x: -QUIET_MODULES, y: -QUIET_MODULES, w: size + QUIET_MODULES * 2, h: size + QUIET_MODULES * 2 },
  };
}
