import { useEffect, useRef, useState } from "react";
import type { SolveInput, SolveResult } from "@jfrusher/knotwork/seating";
import { useNewSeating } from "./useNewSeating";

/** A plan already worked out, or null while it is being worked out. */
export type Engine = (input: SolveInput) => SolveResult | null;

const done = new Map<string, SolveResult>();
const KEPT = 20;

const keyOf = (input: SolveInput) => JSON.stringify(input, (_, value: unknown) => (value instanceof Map || value instanceof Set ? [...value] : value));

/**
 * With the new seating on, an engine that plans in a worker: it answers null,
 * then changes identity once the plan is ready, so a `useMemo` on it plans
 * again. Off: undefined, and the plan is made where it is asked for, as before.
 * `working` is read after the plans are asked for, in the same render.
 */
export function useEngine(): { engine: Engine | undefined; working: () => boolean } {
  const on = useNewSeating((s) => s.on);
  const [failed, setFailed] = useState<string | null>(null);
  const wanted = useRef(new Map<string, SolveInput>());
  const sent = useRef(new Set<string>());
  const worker = useRef<Worker | null>(null);

  // A plan arriving makes a new identity, which is what makes the caller ask again.
  const ask = (): Engine => (input) => {
    const key = keyOf(input);
    const ready = done.get(key);
    if (ready) return ready;
    wanted.current.set(key, input);
    return null;
  };
  const [engine, setEngine] = useState<Engine>(ask);

  // Thrown while rendering, so the error screen shows it rather than a card that waits for ever.
  if (failed) throw new Error(failed);

  useEffect(() => {
    // shortcut: plans asked for and since outdated still run, in order; restart the worker if that is ever felt.
    for (const [key, input] of wanted.current) {
      if (sent.current.has(key)) continue;
      if (!worker.current) {
        worker.current = new Worker(new URL("./solve.worker.ts", import.meta.url));
        worker.current.onmessage = ({ data }: MessageEvent<{ key: string; result: SolveResult }>) => {
          done.set(data.key, data.result);
          if (done.size > KEPT) done.delete(done.keys().next().value!);
          wanted.current.delete(data.key);
          // Forgotten one day, it has to be asked for afresh.
          sent.current.delete(data.key);
          setEngine(ask);
        };
        worker.current.onerror = (event) => setFailed(`The seating engine failed: ${event.message}`);
      }
      sent.current.add(key);
      worker.current.postMessage({ key, input });
    }
  });

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
      sent.current.clear();
    },
    [],
  );

  return { engine: on ? engine : undefined, working: () => on && wanted.current.size > 0 };
}
