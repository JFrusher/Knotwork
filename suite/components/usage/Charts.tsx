import type { ReactNode } from "react";
import type { Bucket } from "@/lib/usage/stats";

/** A titled box every chart sits in. */
export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-charcoal/15 bg-stone p-4">
      <h2 className="font-display text-lg text-charcoal">{title}</h2>
      {note ? <p className="mt-0.5 text-xs text-slate">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** One big number. */
export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-charcoal/15 bg-stone p-3">
      <p className="text-xs text-slate">{label}</p>
      <p className="font-display text-2xl text-charcoal">{value}</p>
      {hint ? <p className="text-xs text-slate">{hint}</p> : null}
    </div>
  );
}

/** Horizontal bars with the number beside each, so nothing depends on seeing the bar. `total` makes the number a share. */
export function Bars({ data, total, suffix = "" }: { data: Bucket[]; total?: number; suffix?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-1.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[9rem_1fr_5.5rem] items-center gap-2 text-sm">
          <span className="truncate text-slate">{d.label}</span>
          <span className="h-3 rounded bg-charcoal/10">
            <span className="block h-3 rounded bg-slate" style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums text-charcoal">
            {d.value}
            {suffix}
            {total ? <span className="text-slate"> · {Math.round((d.value / total) * 100)}%</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

const W = 600;
const H = 140;

/** A column per day (or step). The label is read out in full for a screen reader; the picture shows the shape. */
export function Columns({ data, label }: { data: Bucket[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = W / Math.max(1, data.length);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. Highest ${max}. ${data.map((d) => `${d.label}: ${d.value}`).join(", ")}`} className="w-full">
        <line x1="0" x2={W} y1={H - 1} y2={H - 1} className="stroke-charcoal/30" />
        {data.map((d, i) => {
          const h = (d.value / max) * (H - 12);
          return <rect key={d.label} x={i * step + step * 0.15} y={H - 1 - h} width={step * 0.7} height={h} className="fill-slate" />;
        })}
      </svg>
      <figcaption className="flex justify-between text-xs text-slate">
        <span>{data[0]?.label}</span>
        <span>highest {max}</span>
        <span>{data.at(-1)?.label}</span>
      </figcaption>
    </figure>
  );
}

/** A running total as a line. */
export function Line({ data, label }: { data: Bucket[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const x = (i: number) => (data.length > 1 ? 6 + (i / (data.length - 1)) * (W - 12) : W / 2);
  const y = (v: number) => H - 6 - (v / max) * (H - 18);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. Now ${data.at(-1)?.value ?? 0}. ${data.map((d) => `${d.label}: ${d.value}`).join(", ")}`} className="w-full">
        <line x1="0" x2={W} y1={H - 1} y2={H - 1} className="stroke-charcoal/30" />
        <polyline points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} fill="none" strokeWidth="2.5" className="stroke-slate" />
        {data.map((d, i) => (i === data.length - 1 ? <circle key={d.label} cx={x(i)} cy={y(d.value)} r="4" className="fill-slate" /> : null))}
      </svg>
      <figcaption className="flex justify-between text-xs text-slate">
        <span>{data[0]?.label}</span>
        <span>now {data.at(-1)?.value ?? 0}</span>
        <span>{data.at(-1)?.label}</span>
      </figcaption>
    </figure>
  );
}
