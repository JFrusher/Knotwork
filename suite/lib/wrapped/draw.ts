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

/** The shapes a post comes in: a story, a portrait post, a square post. */
export const SHAPES = {
  story: { label: "Story", width: 1080, height: 1920 },
  portrait: { label: "Portrait post", width: 1080, height: 1350 },
  square: { label: "Square post", width: 1080, height: 1080 },
} as const;
export type Shape = keyof typeof SHAPES;

/**
 * Every figure on one picture, in a grid, in the chosen shape. `slides` are the
 * counted ones only: the opening supplies `title`, and there is no closing.
 */
export function drawSummary(canvas: HTMLCanvasElement, slides: Slide[], title: string, shape: Shape, family: string, host: string): void {
  const { width, height } = SHAPES[shape];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture");
  const [ground, accent, text] = LOOKS[0];

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(40, 40, width - 80, height - 80);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const top = shape === "story" ? 300 : 200;
  ctx.fillStyle = accent;
  ctx.font = `${fit(ctx, "Wedding wrapped", family, 110, width - 200)}px ${family}`;
  ctx.fillText("Wedding wrapped", width / 2, top);
  if (title) {
    ctx.fillStyle = text;
    ctx.font = `${fit(ctx, title, family, 52, width - 200)}px ${family}`;
    ctx.fillText(title, width / 2, top + 80);
  }

  const cols = 2;
  const rows = Math.ceil(slides.length / cols);
  const gridTop = top + 150;
  const cellW = (width - 160) / cols;
  const cellH = Math.min((height - gridTop - 180) / rows, 360);
  slides.forEach((slide, i) => {
    // A last lone figure sits in the middle rather than on the left.
    const alone = i === slides.length - 1 && slides.length % cols === 1;
    const x = alone ? width / 2 : 80 + cellW * ((i % cols) + 0.5);
    const y = gridTop + cellH * Math.floor(i / cols);
    ctx.fillStyle = accent;
    ctx.font = `${fit(ctx, slide.big, family, cellH * 0.55, cellW - 40)}px ${family}`;
    ctx.fillText(slide.big, x, y + cellH * 0.5);
    ctx.fillStyle = text;
    ctx.font = `${Math.min(46, cellH * 0.15)}px ${family}`;
    ctx.fillText(slide.short, x, y + cellH * 0.5 + cellH * 0.2, cellW - 40);
  });

  ctx.fillStyle = text;
  ctx.font = `34px ${family}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(`Planned with Knotwork · ${host}`, width / 2, height - 90, width - 200);
  ctx.globalAlpha = 1;
}
