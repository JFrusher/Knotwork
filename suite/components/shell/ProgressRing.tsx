"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * A ring that fills to `value` (0 to 1) when it appears. Decorative: the
 * figures beside it say the same in words.
 */
export function ProgressRing({ value, size = 48, stroke = 5, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const [shown, setShown] = useState(0);
  // A frame at empty first, so the fill is a transition rather than a jump.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <span aria-hidden className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-charcoal/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - shown)}
          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
          style={{ stroke: "var(--accent-bright, var(--hero-accent))" }}
        />
      </svg>
      {children ? <span className="absolute text-xs text-charcoal tabular-nums">{children}</span> : null}
    </span>
  );
}
