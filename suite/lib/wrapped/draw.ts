import type { Slide } from "./wrapped";

export const WIDTH = 1080;
export const HEIGHT = 1920;

/** The shell's own colours: [ground, big figure, text]. Cycled slide by slide. */
const LOOKS = [
  ["#1c1917", "#d4af37", "#fdfbf7"],
  ["#849e86", "#1c1917", "#fdfbf7"],
  ["#fdfbf7", "#1c1917", "#44403c"],
  ["#f4f1ea", "#a67c00", "#1c1917"],
] as const;

/** The largest size, from `max` down, at which `text` fits `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, family: string, max: number, width: number): number {
  let size = max;
  ctx.font = `${size}px ${family}`;
  while (ctx.measureText(text).width > width && size > 40) {
    size -= 4;
    ctx.font = `${size}px ${family}`;
  }
  return size;
}

function lines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let row = "";
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > width) {
      out.push(row);
      row = word;
    } else row = next;
  }
  return row ? [...out, row] : out;
}

/**
 * One slide at 1080 x 1920, the shape a story is posted in. `family` is the
 * shell's display typeface; `host` is where Knotwork is, printed at the foot.
 */
export function drawSlide(canvas: HTMLCanvasElement, slide: Slide, index: number, family: string, host: string): void {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture");
  const [ground, accent, text] = LOOKS[index % LOOKS.length];
  const inner = WIDTH - 200;

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(60, 60, WIDTH - 120, HEIGHT - 120);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = text;
  ctx.font = `44px ${family}`;
  ctx.fillText(slide.kicker.toUpperCase(), WIDTH / 2, 520, inner);

  ctx.fillStyle = accent;
  ctx.font = `${fit(ctx, slide.big, family, 440, inner)}px ${family}`;
  ctx.fillText(slide.big, WIDTH / 2, 960);

  ctx.fillStyle = text;
  ctx.font = `64px ${family}`;
  lines(ctx, slide.line, inner).forEach((row, i) => ctx.fillText(row, WIDTH / 2, 1100 + i * 84));

  ctx.font = `36px ${family}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(`Planned with Knotwork · ${host}`, WIDTH / 2, HEIGHT - 120, inner);
  ctx.globalAlpha = 1;
}
