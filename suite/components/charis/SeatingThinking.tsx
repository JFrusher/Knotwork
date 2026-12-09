"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const TABLES = [[36, 52], [96, 52], [156, 52], [216, 52]] as const;
const SEATS = 4;
const GUESTS = 16;
const SEAT_R = 16;
const TOTAL = 3.4;

const CAPTIONS = ["Reading your groups…", "Weighing your answers…", "Trying seatings…", "Keeping apart who must be apart…", "Choosing the best…"];

/** Where guest `i` sits at table `k`: round it, four to a table. */
const seat = (k: number, i: number) => {
  const [cx, cy] = TABLES[k % TABLES.length]!;
  const a = (Math.floor(i / TABLES.length) / SEATS) * Math.PI * 2 - Math.PI / 4;
  return { x: cx + SEAT_R * Math.cos(a), y: cy + SEAT_R * Math.sin(a) };
};

/** Everyone starts as one loose pile at the foot, in a fixed scatter. */
const pile = (i: number) => ({ x: 96 + ((i * 37) % 49) - 4, y: 100 + ((i * 17) % 9) });

/**
 * A beat of thinking before the plan: the guests gather, are tried at the
 * wrong tables, then the right ones, and the tables light gold. The plan is
 * already worked out; this is the pause that shows it was weighed.
 */
export function SeatingThinking({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion();
  const [caption, setCaption] = useState(0);

  useEffect(() => {
    if (still) return onDone();
    const done = window.setTimeout(onDone, TOTAL * 1000 + 300);
    const tick = window.setInterval(() => setCaption((c) => Math.min(c + 1, CAPTIONS.length - 1)), (TOTAL * 1000) / CAPTIONS.length);
    return () => {
      window.clearTimeout(done);
      window.clearInterval(tick);
    };
  }, [still, onDone]);

  if (still) return null;
  return (
    <div role="status" aria-live="polite" className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-center">
      <svg viewBox="0 0 252 116" className="mx-auto w-full max-w-[300px]" aria-hidden>
        {TABLES.map(([cx, cy], k) => (
          <g key={k}>
            <circle cx={cx} cy={cy} r={9} fill="none" stroke="#d6d3d1" strokeWidth={1.5} />
            <motion.circle
              cx={cx}
              cy={cy}
              r={22}
              fill="rgb(212 175 55 / 0.12)"
              stroke="#D4AF37"
              strokeWidth={2}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: [0, 0, 1], scale: [0.7, 0.7, 1] }}
              transition={{ duration: TOTAL, times: [0, 0.72, 0.86], delay: k * 0.05 }}
              style={{ transformOrigin: `${cx}px ${cy}px`, filter: "drop-shadow(0 0 5px rgb(212 175 55 / 0.7))" }}
            />
          </g>
        ))}
        {Array.from({ length: GUESTS }, (_, i) => {
          const from = pile(i);
          const tries = [seat(i + 1, i), seat(i + 2, i), seat(i + 3, i)];
          const end = seat(i, i);
          return (
            <motion.circle
              key={i}
              r={3.2}
              fill="#1c1917"
              initial={{ cx: from.x, cy: from.y }}
              animate={{ cx: [from.x, tries[0]!.x, tries[1]!.x, tries[2]!.x, end.x], cy: [from.y, tries[0]!.y, tries[1]!.y, tries[2]!.y, end.y] }}
              transition={{ duration: TOTAL, times: [0, 0.28, 0.5, 0.7, 0.86], ease: "easeInOut", delay: (i % 8) * 0.04 }}
            />
          );
        })}
      </svg>
      <AnimatePresence mode="wait">
        <motion.p key={caption} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="mt-1 text-xs text-slate">
          {CAPTIONS[caption]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
