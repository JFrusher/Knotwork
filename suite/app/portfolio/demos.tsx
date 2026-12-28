"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const COLOURS = ["#d4af37", "#8fbf9d", "#e58a7c", "#93b7d6"];
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Draws while the canvas is on screen; `t` is seconds since it came into view or was replayed. */
function useCanvas(draw: (g: CanvasRenderingContext2D, t: number, w: number, h: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const start = useRef<number | null>(null);
  const latest = useRef(draw);
  latest.current = draw;

  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext("2d")!;
    let frame = 0;
    const tick = (now: number) => {
      start.current ??= now;
      const d = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * d)) {
        canvas.width = Math.round(w * d);
        canvas.height = Math.round(h * d);
      }
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      // Reduced motion gets the finished picture.
      latest.current(g, still() ? 60 : (now - start.current) / 1000, w, h);
      frame = requestAnimationFrame(tick);
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry!.isIntersecting) frame = requestAnimationFrame(tick);
    });
    seen.observe(canvas);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return [ref, useCallback(() => void (start.current = null), [])] as const;
}

const BUTTON = "mt-3 mr-2 min-h-11 rounded-md border border-charcoal px-4 text-sm font-bold text-charcoal hover:bg-stone";

const STRANDS = [
  ["The problem.", "Planning seats in Excel was painful, and I couldn’t picture the room."],
  ["The app.", "All its tools work from the same wedding."],
  ["The hard parts.", "Automatic seating and live sync."],
  ["Safety.", "Access rules, tests and weekly releases."],
] as const;

/** The four skills and the rope they make. Pointing at a skill picks out its cord. */
export function Rope({ children, actions }: { children: React.ReactNode; actions: React.ReactNode }) {
  const [lit, setLit] = useState<number | null>(null);
  const [ref] = useCanvas((g, t, w, h) => {
    const grow = Math.min(1, t / 2.6);
    // The cords turn for a few seconds and come to rest, so nothing moves for ever.
    const turn = 3.6 * (1 - Math.exp(-Math.min(t, 8) / 3));
    const point = (k: number, u: number) => {
      const tight = Math.min(1, u * 1.5);
      const a = u * Math.PI * 5 + (k * Math.PI) / 2 - turn;
      const amp = w * 0.2 * (1 - tight) + w * 0.085 * tight;
      const spread = (k - 1.5) * w * 0.1 * (1 - tight) ** 2;
      return [w / 2 + spread + Math.sin(a) * amp, u * h, Math.cos(a)] as const;
    };
    const pieces = [];
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 110 * grow; i++) {
        const from = point(k, i / 110);
        const to = point(k, (i + 1.6) / 110);
        pieces.push({ from, to, k, depth: (from[2] + to[2]) / 2 });
      }
    }
    // Back to front, which is what makes one cord pass over another.
    pieces.sort((a, b) => a.depth - b.depth);
    const thick = Math.max(9, w * 0.04);
    for (const { from, to, k, depth } of pieces) {
      const size = thick * (1 + depth * 0.18);
      const stroke = (colour: string, width: number) => {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.lineCap = width > size ? "butt" : "round";
        g.beginPath();
        g.moveTo(from[0], from[1]);
        g.lineTo(to[0], to[1]);
        g.stroke();
      };
      g.globalAlpha = lit === null || lit === k ? 1 : 0.18;
      stroke("#1c1917", size + 4);
      stroke(COLOURS[k]!, size);
      g.globalAlpha *= Math.max(0, -depth) * 0.45;
      stroke("#1c1917", size);
    }
    g.globalAlpha = 1;
  });

  return (
    <div className="mx-auto grid max-w-5xl items-center gap-8 px-5 py-12 md:grid-cols-[1.35fr_.65fr]">
      <div>
        {children}
        <ul className="mt-7">
          {STRANDS.map(([name, line], i) => (
            <li key={name}>
              <button
                type="button"
                className="flex items-baseline gap-3 py-1 text-left"
                onMouseEnter={() => setLit(i)}
                onMouseLeave={() => setLit(null)}
                onFocus={() => setLit(i)}
                onBlur={() => setLit(null)}
              >
                <span aria-hidden className="h-[.45rem] w-7 shrink-0 self-center rounded-full" style={{ background: COLOURS[i] }} />
                <span>
                  <b className="text-parchment">{name}</b> {line}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {actions}
      </div>
      <canvas
        ref={ref}
        role="img"
        aria-label="Four coloured cords braiding together into one rope"
        className="block h-80 w-full [mask-image:linear-gradient(transparent,#000_16%,#000_88%,transparent)] md:h-[34rem]"
      />
    </div>
  );
}

const HOUSEHOLDS = ["#d4af37", "#457353", "#a63228", "#3f6b8f", "#7a5a9e", "#57534e"];
const TABLES = [[110, 100], [280, 250], [450, 100]] as const;
const scatter = () => Array.from({ length: 24 }, () => [20 + Math.random() * 520, 20 + Math.random() * 320] as const);

export function Seating() {
  const from = useRef<ReturnType<typeof scatter> | null>(null);
  const [ref, replay] = useCanvas((g, t, w) => {
    from.current ??= scatter();
    g.scale(w / 560, w / 560);
    for (const [x, y] of TABLES) {
      g.beginPath();
      g.arc(x, y, 46, 0, 7);
      g.fillStyle = "#f4f1ea";
      g.fill();
      g.strokeStyle = "#d8d2c6";
      g.lineWidth = 2;
      g.stroke();
    }
    from.current.forEach(([sx, sy], i) => {
      const [x, y] = TABLES[Math.floor(i / 8)]!;
      const angle = ((i % 8) / 8) * Math.PI * 2;
      const eased = 1 - (1 - Math.max(0, Math.min(1, (t - 0.4 - i * 0.04) / 1.1))) ** 3;
      g.beginPath();
      g.arc(sx + (x + Math.cos(angle) * 68 - sx) * eased, sy + (y + Math.sin(angle) * 68 - sy) * eased, 11, 0, 7);
      g.fillStyle = HOUSEHOLDS[Math.floor(i / 4)]!;
      g.fill();
    });
  });

  return (
    <>
      <canvas ref={ref} role="img" aria-label="Guests moving into seats around three tables, households together" className="block aspect-[14/9] w-full" />
      <button type="button" className={BUTTON} onClick={() => { from.current = null; replay(); }}>
        Seat them again
      </button>
    </>
  );
}

const ROWS = [["Priya", "Table 1", "Table 3", 0], ["Sam", "Table 2", "Table 5", 1], ["Noor", "Table 4", "Table 4", null]] as const;

export function Sync() {
  const [ref, replay] = useCanvas((g, t, w) => {
    g.scale(w / 560, w / 560);
    const merged = t > 5.5;
    const offline = t > 1 && t < 4.5;
    ["Your phone", "Partner’s phone"].forEach((name, phone) => {
      const x = phone ? 310 : 30;
      g.fillStyle = "#fff";
      g.strokeStyle = "#1c1917";
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x, 40, 220, 290, 24);
      g.fill();
      g.stroke();
      g.fillStyle = "#1c1917";
      g.font = "20px Georgia, serif";
      g.fillText(name, x + 22, 78);
      g.font = "14px sans-serif";
      g.fillStyle = offline && phone ? "#a63228" : "#457353";
      g.fillText(offline && phone ? "Offline" : "Online", x + 22, 100);
      ROWS.forEach(([guest, before, after, editor], i) => {
        const changed = editor !== null && (merged || (editor === phone && t > 2 + editor));
        const y = 130 + i * 52;
        g.fillStyle = changed ? (editor ? "#f5ebdc" : "#e6eee8") : "#f4f1ea";
        g.beginPath();
        g.roundRect(x + 16, y, 188, 40, 8);
        g.fill();
        g.fillStyle = "#1c1917";
        g.font = "16px sans-serif";
        g.fillText(guest, x + 28, y + 25);
        g.fillText(changed ? after : before, x + 135, y + 25);
      });
    });
    if (t > 4.5 && t < 5.8) {
      const p = (t - 4.5) / 1.3;
      for (const [x, colour, y] of [[250 + 60 * p, "#457353", 150], [310 - 60 * p, "#8c6110", 202]] as const) {
        g.beginPath();
        g.arc(x, y, 9, 0, 7);
        g.fillStyle = colour;
        g.fill();
      }
    }
    if (merged) {
      g.fillStyle = "#1c1917";
      g.font = "16px sans-serif";
      g.textAlign = "center";
      g.fillText("Both changes kept", 280, 352);
      g.textAlign = "left";
    }
  });

  return (
    <>
      <canvas ref={ref} role="img" aria-label="Two phones change different guests, then both changes appear on both" className="block aspect-[14/9] w-full" />
      <button type="button" className={BUTTON} onClick={replay}>
        Play again
      </button>
    </>
  );
}

const CHECKS = ["Typecheck", "Tests", "Build", "Lint"];

/** The merge gate, to try: a broken change stops at the check that catches it. */
export function Gates() {
  const [run, setRun] = useState<{ fail: number | null; done: number } | null>(null);
  const stop = run?.fail === null || run === null ? CHECKS.length : run.fail + 1;

  useEffect(() => {
    if (!run || run.done >= stop) return;
    const timer = setTimeout(() => setRun({ ...run, done: run.done + 1 }), still() ? 0 : 550);
    return () => clearTimeout(timer);
  }, [run, stop]);

  const verdict = !run
    ? "Try both."
    : run.done < stop
      ? "Checking…"
      : run.fail === null
        ? "Merged. Released on Monday."
        : "Stopped here. Nothing merges.";

  return (
    <>
      <ul className="grid gap-2">
        {CHECKS.map((check, i) => {
          const result = run && i < run.done ? (i === run.fail ? "Failed" : "Passed") : "";
          return (
            <li
              key={check}
              className={`flex justify-between rounded-lg border px-4 py-2.5 transition-colors ${
                result === "Passed" ? "border-ok bg-ok-soft" : result === "Failed" ? "border-danger bg-danger-soft" : "border-charcoal/20"
              }`}
            >
              {check}
              <span>{result}</span>
            </li>
          );
        })}
      </ul>
      <button type="button" className={BUTTON} onClick={() => setRun({ fail: null, done: 0 })}>
        Send a good change
      </button>
      <button type="button" className={BUTTON} onClick={() => setRun({ fail: 1, done: 0 })}>
        Send a broken change
      </button>
      <p aria-live="polite" className="mt-3 text-sm">
        {verdict}
      </p>
    </>
  );
}

/** A figure that counts up the first time it is seen. */
export function Count({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);

  useEffect(() => {
    if (still()) return;
    let frame = 0;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.max(0, Math.min(1, (now - start) / 1200));
        setValue(Math.round(to * (1 - (1 - p) ** 3)));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    seen.observe(ref.current!);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to]);

  return <span ref={ref}>{value}</span>;
}

/** A silent clip that plays while it is on screen, with controls to stop it. */
export function Clip({ name, caption }: { name: string; caption: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current!;
    if (still()) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return video.pause();
      // A browser that refuses to start it leaves the poster and the play button.
      video.play().catch(() => {});
    }, { threshold: 0.5 });
    seen.observe(video);
    return () => seen.disconnect();
  }, []);

  return (
    <figure>
      <video ref={ref} src={`/spotlight/${name}.mp4`} poster={`/spotlight/${name}.webp`} aria-label={caption} muted loop playsInline controls preload="none" className="block w-full rounded-lg border border-charcoal/10 bg-stone" />
      <figcaption className="mt-2 text-sm">{caption}</figcaption>
    </figure>
  );
}
