"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { nowNext, type Moment } from "@/lib/assistant/today";
import { hhmm } from "@/lib/dates";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/**
 * The wedding day at a glance: what is on now, what is next, and who is on
 * each job. Kept to the minute, from the run of the day, on this device.
 */
export function NowNext() {
  const doc = useKnotworkStore((s) => s.doc);
  const [minutes, setMinutes] = useState(sinceMidnight);
  useEffect(() => {
    const tick = window.setInterval(() => setMinutes(sinceMidnight()), 30_000);
    return () => window.clearInterval(tick);
  }, []);
  const { now, next } = useMemo(() => nowNext(doc, minutes), [doc, minutes]);
  if (!now && !next) return null;

  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      {now ? <Block moment={now} label="Now" minutes={minutes} live /> : null}
      {next ? <Block moment={next} label="Next" minutes={minutes} /> : null}
    </div>
  );
}

function Block({ moment, label, minutes, live = false }: { moment: Moment; label: string; minutes: number; live?: boolean }) {
  const left = live ? moment.endMin - minutes : moment.startMin - minutes;
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border p-3.5 ${live ? "border-gold/60 bg-gradient-to-b from-white to-[#fbf4dc]" : "border-charcoal/10 bg-white/60"}`}
    >
      <div className="flex items-center gap-2 text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">
        {live ? <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-gold shadow-[0_0_8px_rgb(212_175_55/0.9)]" /> : null}
        {label} · {hhmm(moment.startMin)}–{hhmm(moment.endMin)}
      </div>
      <div className="mt-1 font-display text-[1.15rem] leading-tight text-charcoal">{moment.label}</div>
      <div className="text-xs text-slate">
        {[moment.location, live ? `${left} min left` : `in ${left} min`].filter(Boolean).join(" · ")}
      </div>
      {moment.jobs.length ? (
        <ul className="mt-2 space-y-0.5 text-sm text-charcoal">
          {moment.jobs.map(({ job, who }) => (
            <li key={job}>
              {job}
              <span className="text-slate">{who.length ? ` · ${who.join(", ")}` : " · nobody yet"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </motion.div>
  );
}

function sinceMidnight(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
