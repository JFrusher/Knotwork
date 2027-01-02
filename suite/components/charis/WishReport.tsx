"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Minus } from "lucide-react";
import type { WhyNot } from "@jfrusher/knotwork/seating";
import type { Wishes } from "@/lib/assistant/actions";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { briefWrite, readSeatingBrief, withoutRule } from "@/lib/seating/brief";

/** What was asked, and of which plan: a new plan numbers its wishes afresh. */
type Asked = { of: Wishes; index: number; why: WhyNot | { kind: "chairs" } | null };

/**
 * How a seating plan does on what the couple asked for: how many wishes it
 * meets, each one it misses, and on request why, found by planning again in a
 * worker. A missed wish, or the one it clashes with, can be dropped here.
 */
export function WishReport({ wishes, planning }: { wishes: Wishes; planning: boolean }) {
  const [held, setAsked] = useState<Asked | null>(null);
  const asked = held?.of === wishes ? held : null;
  const [failed, setFailed] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  if (failed) throw new Error(failed);

  const met = wishes.list.filter((w) => w.met).length;
  const words = (index: number) => wishes.list.find((w) => w.index === index)?.words ?? "another wish";

  const ask = (index: number) => {
    worker.current?.terminate();
    // The engine knows tables, not chairs: this one it cannot explain.
    if (wishes.list.find((w) => w.index === index)?.chairs) return setAsked({ of: wishes, index, why: { kind: "chairs" } });
    worker.current = new Worker(new URL("../../lib/seating/solve.worker.ts", import.meta.url));
    worker.current.onmessage = ({ data }: MessageEvent<{ result: WhyNot }>) => setAsked({ of: wishes, index, why: data.result });
    worker.current.onerror = (event) => setFailed(`The seating engine failed: ${event.message}`);
    worker.current.postMessage({ key: String(index), input: wishes.input, why: index });
    setAsked({ of: wishes, index, why: null });
  };

  const drop = (index: number) => {
    const { doc, raw, setSlices } = useKnotworkStore.getState();
    setSlices([briefWrite(raw, withoutRule(readSeatingBrief(doc), wishes.input.brief.rules[index]!))], { label: "Charis: removed a seating wish" });
    setAsked(null);
  };

  return (
    <div className="mt-3 rounded-xl border border-charcoal/10 bg-white/60 px-3 py-2 text-sm text-charcoal">
      <p className="font-medium">
        Your wishes: {met} of {wishes.list.length} met
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {wishes.list.map((wish) => (
          <li key={wish.index}>
            <div className="flex items-start gap-2">
              {wish.met ? <Check size={14} className="mt-0.5 shrink-0 text-gold" aria-label="Met" /> : <Minus size={14} className="mt-0.5 shrink-0 text-warn" aria-label="Not met" />}
              <span className="min-w-0 flex-1">{wish.words}</span>
              {!wish.met && asked?.index !== wish.index ? (
                <button type="button" onClick={() => ask(wish.index)} aria-label={`Why not? ${wish.words}`} className="shrink-0 text-xs text-slate underline underline-offset-2 hover:text-charcoal">
                  Why not?
                </button>
              ) : null}
            </div>
            {!wish.met && asked?.index === wish.index ? (
              <div role="status" className="mt-1.5 rounded-lg bg-stone/60 px-3 py-2 text-xs text-slate">
                {asked.why === null ? (
                  "Looking into it…"
                ) : (
                  <>
                    <p className="text-charcoal">{sentence(asked.why, words)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setAsked(null)} className="rounded-full bg-charcoal px-3 py-1 text-parchment transition hover:bg-slate">
                        Keep the plan as it is
                      </button>
                      {asked.why.kind === "clashes" ? (
                        asked.why.with.map((other) => (
                          <button key={other} type="button" disabled={planning} onClick={() => drop(other)} className="rounded-full border border-gold/40 bg-white px-3 py-1 text-charcoal transition hover:border-gold">
                            Drop “{words(other)}”
                          </button>
                        ))
                      ) : (
                        <button type="button" disabled={planning} onClick={() => drop(wish.index)} className="rounded-full border border-gold/40 bg-white px-3 py-1 text-charcoal transition hover:border-gold">
                          Drop this wish
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function sentence(why: NonNullable<Asked["why"]>, words: (index: number) => string): string {
  switch (why.kind) {
    case "chairs":
      return "There are no two free chairs side by side at their table.";
    case "possible":
      return "It can be done, but only by giving up other things or moving more people.";
    case "impossible":
      return "It can’t be done in this room, even without your other wishes.";
    case "clashes":
      return `It clashes with another wish: ${why.with.map(words).join("; or ")}.`;
    case "crowded":
      return "It can’t be done alongside all your other wishes together.";
  }
}
