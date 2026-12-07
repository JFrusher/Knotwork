"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * The Knotwork mark, alive: a gold ring (the table) and eight seats.
 *
 * - `idle`: the seats breathe, one after another round the table.
 * - `thinking`: the waltz. Opposite seats trade places on curved paths that
 *   pass either side of the centre — the four on the axes, then the four on
 *   the diagonals — while a gold arc sweeps the ring. The mark is symmetric
 *   under that swap, so the loop has no seam.
 * - `listening`: each seat steps out from the table with the voice's `level`.
 *
 * `tile` draws it as the app icon (charcoal tile, cream seats); without it,
 * charcoal seats on whatever it sits on.
 */
export type MarkState = "idle" | "thinking" | "listening";

const C = 16;
const R = 10.2;
const SEATS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4 - Math.PI / 2;
  return { x: C + R * Math.cos(a), y: C + R * Math.sin(a), a };
});

/** One waltz cycle: phase 0 moves the axis seats, phase 1 the diagonals. */
const CYCLE = 2.8;
const STEPS = 16;

/** A seat's path to the seat opposite, bowing to one side of the centre. */
function crossing(i: number): { cx: number[]; cy: number[]; r: number[] } {
  const from = SEATS[i]!;
  const to = SEATS[(i + 4) % 8]!;
  // The bow is perpendicular to the path, so the two dancers pass, never meet.
  const bow = 4.2;
  const ctrl = { x: C - Math.sin(from.a) * bow * 2, y: C + Math.cos(from.a) * bow * 2 };
  const cx: number[] = [];
  const cy: number[] = [];
  const r: number[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const t = ease(s / STEPS);
    const u = 1 - t;
    cx.push(u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x);
    cy.push(u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y);
    // A step forward as they cross the floor.
    r.push(1.7 + 0.55 * Math.sin(Math.PI * (s / STEPS)));
  }
  return { cx, cy, r };
}

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Keyframes for one seat over the whole cycle: hold while the other phase dances. */
function waltz(i: number) {
  const move = crossing(i);
  const hold = (v: number) => Array.from({ length: STEPS + 1 }, () => v);
  const seat = SEATS[i]!;
  const moving = i % 2; // 0: axes go first, 1: diagonals go second
  const first = moving === 0 ? move : { cx: hold(seat.x), cy: hold(seat.y), r: hold(1.7) };
  const end = SEATS[(i + 4) % 8]!;
  const second = moving === 1 ? move : { cx: hold(end.x), cy: hold(end.y), r: hold(1.7) };
  // After both phases every seat sits opposite where it began; by symmetry that is
  // the starting picture, so the last frame jumps back unseen.
  return {
    cx: [...first.cx, ...second.cx],
    cy: [...first.cy, ...second.cy],
    r: [...first.r, ...second.r],
  };
}

export function CharisMark({
  state = "idle",
  level = 0,
  tile = false,
  size = 32,
  className,
}: {
  state?: MarkState;
  /** 0–1, the voice's loudness, while listening. */
  level?: number;
  tile?: boolean;
  size?: number;
  className?: string;
}) {
  const still = useReducedMotion();
  const seatFill = tile ? "#FDFBF7" : "var(--color-charcoal)";
  const duration = CYCLE;
  const times = Array.from({ length: (STEPS + 1) * 2 }, (_, k) => k / ((STEPS + 1) * 2 - 1));

  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden>
      {tile ? <rect width="32" height="32" rx="7" fill="#1C1917" /> : null}

      {/* The table. A faint whole ring, and a bright arc that sweeps it while thinking. */}
      <circle cx={C} cy={C} r="7.5" fill="none" stroke="#D4AF37" strokeWidth="1.6" opacity={state === "thinking" && !still ? 0.35 : 1} />
      {state === "thinking" && !still ? (
        <motion.circle
          cx={C}
          cy={C}
          r="7.5"
          fill="none"
          stroke="#D4AF37"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="16 31.1"
          style={{ originX: "50%", originY: "50%" }}
          animate={{ rotate: 360 }}
          transition={{ duration: duration, ease: "linear", repeat: Infinity }}
        />
      ) : null}

      {SEATS.map((seat, i) => {
        if (still) {
          return (
            <motion.circle
              key={i}
              cx={seat.x}
              cy={seat.y}
              r={1.7}
              fill={seatFill}
              animate={state === "thinking" ? { opacity: [1, 0.45, 1] } : { opacity: 1 }}
              transition={{ duration: 1.6, repeat: state === "thinking" ? Infinity : 0, delay: i * 0.1 }}
            />
          );
        }
        if (state === "thinking") {
          return (
            <motion.circle
              key={`w${i}`}
              fill={seatFill}
              initial={{ cx: seat.x, cy: seat.y, r: 1.7 }}
              animate={waltz(i)}
              transition={{ duration: duration, times, ease: "linear", repeat: Infinity }}
            />
          );
        }
        if (state === "listening") {
          // Uneven on purpose: a row of equal bars reads as a meter, not a voice.
          const out = level * (1.6 + 1.4 * Math.abs(Math.sin(i * 2.3 + level * 9)));
          return (
            <motion.circle
              key={`l${i}`}
              fill={seatFill}
              initial={{ cx: seat.x, cy: seat.y, r: 1.7 }}
              animate={{ cx: C + (R + out) * Math.cos(seat.a), cy: C + (R + out) * Math.sin(seat.a), r: 1.7 + level * 0.5 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
            />
          );
        }
        return (
          <motion.circle
            key={`i${i}`}
            cx={seat.x}
            cy={seat.y}
            fill={seatFill}
            // A first radius: without one the circle is drawn with r="undefined" before the animation starts.
            initial={{ r: 1.7 }}
            animate={{ r: [1.7, 2.05, 1.7] }}
            transition={{ duration: 3.2, repeat: Infinity, delay: i * 0.4, ease: "easeInOut" }}
          />
        );
      })}
    </svg>
  );
}
