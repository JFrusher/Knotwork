"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { summarise } from "@/lib/model/content";
import { todayIso } from "@/lib/dates";
import { TOOLBOX_HREF, TOOLS } from "@/lib/tools";
import { chooseTip, readTipState, type Tip, type TipState } from "@/lib/tips/tips";
import { isExampleWedding } from "@/lib/tour/exampleWedding";

/** A wedding with no account has no id: it is the one on this device. */
const stateKey = (weddingId: string | null) => `knotwork.tips.${weddingId ?? "device"}`;

/**
 * At most one tip a day: a tool this wedding has not added, said when its own
 * work would help. "Add" shows the tool; "Not for me" never offers that tip again.
 * What it has said lives in this browser, like the other nudges.
 */
export function TipCard() {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const setSlice = useKnotworkStore((s) => s.setSlice);
  const [shown, setShown] = useState<{ tip: Tip; state: TipState } | null>(null);
  const hidden = hiddenToolIds(doc);

  useEffect(() => {
    if (!ready || isExampleWedding(raw)) return setShown(null);
    const before = readTipState(localStorage.getItem(stateKey(weddingId)));
    const chosen = chooseTip(summarise(raw), hidden, before, todayIso());
    if (chosen.state !== before) localStorage.setItem(stateKey(weddingId), JSON.stringify(chosen.state));
    setShown(chosen.tip && { tip: chosen.tip, state: chosen.state });
  }, [ready, weddingId, raw, hidden]);

  if (!shown) return null;
  const { tip, state } = shown;
  const tool = TOOLS.find((t) => t.id === tip.tool)!;

  const add = () => setSlice("tools", withTool(useKnotworkStore.getState().raw, tool.id, true), { label: `adding ${tool.name}` });
  const notForMe = () => {
    localStorage.setItem(stateKey(weddingId), JSON.stringify({ ...state, muted: [...state.muted, tip.id] }));
    setShown(null);
  };

  return (
    <section aria-label={`Tip: ${tip.title}`} className="mb-8 flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm text-charcoal">
        <p className="font-medium">{tip.title}</p>
        <p className="mt-0.5 text-slate">{tip.body}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={add}
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25"
        >
          Add {tool.name}
        </button>
        <Link href={TOOLBOX_HREF} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          What is it?
        </Link>
        <button type="button" onClick={notForMe} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Not for me
        </button>
      </div>
    </section>
  );
}
