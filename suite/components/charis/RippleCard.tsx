"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Minus, Plus, Waves } from "lucide-react";
import { assistantContext } from "@/lib/assistant/context";
import { ripple, rippleLines } from "@/lib/assistant/ripple";
import { cashIn } from "@/lib/money/pounds";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/**
 * A what-if to play with: the number Charis was asked about, turned up and
 * down here, the knock-on worked out again on each tap. On this device, from
 * the wedding as it is: no question to her, nothing sent.
 */
const STEP = 5;

export function RippleCard({ start }: { start: number }) {
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const wedding = useMemo(() => assistantContext(doc, raw).wedding, [doc, raw]);
  const [change, setChange] = useState(start);
  const r = ripple(wedding, change);
  const lines = rippleLines(r, cashIn(doc.event));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 rounded-[1.35rem] border border-gold/40 bg-gradient-to-b from-white to-parchment p-4 shadow-[0_12px_32px_-16px_rgb(212_175_55/0.7)]"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f6e7b0] to-gold text-charcoal">
          <Waves size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">What if</div>
          <div className="font-display text-[1.05rem] text-charcoal" aria-live="polite">
            {r.change === 0 ? "No change" : `${r.change > 0 ? "+" : "−"}${Math.abs(r.change)} guests`}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {[
            { by: -STEP, icon: Minus, label: `${STEP} fewer guests` },
            { by: STEP, icon: Plus, label: `${STEP} more guests` },
          ].map(({ by, icon: Icon, label }) => (
            <button
              key={by}
              type="button"
              aria-label={label}
              onClick={() => setChange(r.change + by)}
              className="grid size-8 place-items-center rounded-full border border-charcoal/10 bg-white text-charcoal transition hover:border-gold"
            >
              <Icon size={14} />
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {lines.map((line) => {
          const [what, ...rest] = line.split(": ");
          return (
            <li key={what} className="rounded-xl bg-stone/60 px-3 py-1.5 text-sm text-charcoal">
              <span className="font-medium">{what}</span>
              <span className="text-slate">: {rest.join(": ")}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate">Worked out on this device from your wedding as it is now.</p>
    </motion.div>
  );
}
