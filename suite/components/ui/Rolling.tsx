"use client";

import { useEffect, useRef, useState } from "react";

const MS = 600;

/** A count that counts up or down to its new value, rather than jumping. */
export function Rolling({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const at = useRef(value);

  useEffect(() => {
    if (at.current === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      at.current = value;
      setShown(value);
      return;
    }
    const from = at.current;
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - began) / MS);
      at.current = k === 1 ? value : Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      setShown(at.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className="tabular-nums">{shown}</span>;
}
