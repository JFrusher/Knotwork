"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { summarise } from "@/lib/model/content";
import { daysUntil, todayIso } from "@/lib/dates";
import { TOOLBOX_HREF, TOOLS } from "@/lib/tools";
import { chooseTip, readTipState, type Tip, type TipState } from "@/lib/tips/tips";
import { chooseSpotlight, type Spotlight } from "@/lib/spotlight/spotlight";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";

/** A wedding with no account has no id: it is the one on this device. */
const keyOf = (kind: "tips" | "spotlight", weddingId: string | null) => `knotwork.${kind}.${weddingId ?? "device"}`;

type Shown = { kind: "tips"; tip: Tip; state: TipState } | { kind: "spotlight"; spotlight: Spotlight; state: TipState };

const BUTTON = "inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25";
const QUIET = "min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal";

/**
 * At most one thing a day: a tool this wedding has not added, said when its
 * own work would help (a tip), or else one of the features it has, shown at
 * work in a short clip (a spotlight). What it has said lives in this browser,
 * like the other nudges.
 */
/** The wedding's date as stored, or "" where there is none. */
const readEventDate = (raw: Record<string, unknown>) => String((raw["event"] as { date?: unknown } | undefined)?.date ?? "");

export function TipCard() {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const setSlice = useKnotworkStore((s) => s.setSlice);
  const [shown, setShown] = useState<Shown | null>(null);
  const hidden = hiddenToolIds(doc);

  useEffect(() => {
    if (!ready || isExampleWedding(raw)) return setShown(null);
    const today = todayIso();
    // Nobody wants a new feature in the final week.
    const date = readEventDate(raw);
    if (date && daysUntil(date, today) >= 0 && daysUntil(date, today) <= 7) return setShown(null);
    const tips = readTipState(localStorage.getItem(keyOf("tips", weddingId)));
    const tip = chooseTip(summarise(raw), hidden, tips, today);
    if (tip.state !== tips) localStorage.setItem(keyOf("tips", weddingId), JSON.stringify(tip.state));
    if (tip.tip) return setShown({ kind: "tips", tip: tip.tip, state: tip.state });
    // Today's slot went to a tip (now added or muted): a spotlight must not take its place.
    if (tip.state.today?.on === today) return setShown(null);
    const spotlights = readTipState(localStorage.getItem(keyOf("spotlight", weddingId)));
    const spot = chooseSpotlight(new Set(TOOLS.map((t) => t.id).filter((id) => !hidden.has(id))), spotlights, today);
    if (spot.state !== spotlights) localStorage.setItem(keyOf("spotlight", weddingId), JSON.stringify(spot.state));
    setShown(spot.spotlight && { kind: "spotlight", spotlight: spot.spotlight, state: spot.state });
  }, [ready, weddingId, raw, hidden]);

  if (!shown) return null;
  const id = shown.kind === "tips" ? shown.tip.id : shown.spotlight.id;
  const mute = () => {
    localStorage.setItem(keyOf(shown.kind, weddingId), JSON.stringify({ ...shown.state, muted: [...shown.state.muted, id] }));
    setShown(null);
  };

  if (shown.kind === "spotlight") return <SpotlightView spotlight={shown.spotlight} onNotInterested={mute} />;

  const { tip } = shown;
  const tool = TOOLS.find((t) => t.id === tip.tool)!;
  const add = () => setSlice("tools", withTool(useKnotworkStore.getState().raw, tool.id, true), { label: `adding ${tool.name}` });
  return (
    <section aria-label={`Tip: ${tip.title}`} className="mb-8 flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm text-charcoal">
        <p className="font-medium">{tip.title}</p>
        <p className="mt-0.5 text-slate">{tip.body}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" onClick={add} className={BUTTON}>
          Add {tool.name}
        </button>
        <Link href={TOOLBOX_HREF} className={QUIET}>
          What is it?
        </Link>
        <button type="button" onClick={mute} className={QUIET}>
          Not for me
        </button>
      </div>
    </section>
  );
}

/** The clip plays on its own, silent and looping; for someone who asked for less motion it is a still with controls. */
function SpotlightView({ spotlight, onNotInterested }: { spotlight: Spotlight; onNotInterested: () => void }) {
  const [still, setStill] = useState(false);
  useEffect(() => setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return (
    <section aria-label={`Spotlight: ${spotlight.title}`} className="mb-8 flex flex-col gap-4 rounded-lg border border-gold/50 bg-gold/10 p-4 sm:flex-row sm:items-center">
      <video
        key={String(still)}
        className="aspect-[16/10] w-full shrink-0 rounded bg-charcoal/10 object-cover sm:w-80"
        src={`/spotlight/${spotlight.clip}.mp4`}
        poster={`/spotlight/${spotlight.clip}.webp`}
        muted
        loop
        playsInline
        preload="none"
        autoPlay={!still}
        controls={still}
        aria-label={spotlight.title}
      />
      <div className="text-sm text-charcoal">
        <p className="text-xs tracking-widest text-slate uppercase">Did you know</p>
        <p className="mt-1 text-lg font-medium">{spotlight.title}</p>
        <p className="mt-1 text-slate">{spotlight.body}</p>
        <div className="mt-3 flex items-center gap-3">
          {spotlight.href && (
            <Link href={spotlight.href} className={BUTTON}>
              Try it
            </Link>
          )}
          <button type="button" onClick={onNotInterested} className={QUIET}>
            Not interested
          </button>
        </div>
      </div>
    </section>
  );
}
