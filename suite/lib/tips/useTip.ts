"use client";

import { useEffect, useState } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { summarise } from "@/lib/model/content";
import { daysUntil, todayIso } from "@/lib/dates";
import { TOOLS } from "@/lib/tools";
import { chooseSpotlight, type Spotlight } from "@/lib/spotlight/spotlight";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { chooseTip, readTipState, type Tip, type TipState } from "./tips";

/** A wedding with no account has no id: it is the one on this device. */
const keyOf = (kind: "tips" | "spotlight", weddingId: string | null) => `knotwork.${kind}.${weddingId ?? "device"}`;

type Offered = { kind: "tips"; tip: Tip; state: TipState } | { kind: "spotlight"; spotlight: Spotlight; state: TipState };

/** The wedding's date as stored, or "" where there is none. */
const readEventDate = (raw: Record<string, unknown>) => String((raw["event"] as { date?: unknown } | undefined)?.date ?? "");

/**
 * At most one thing a day: a tool this wedding has not added, said when its
 * own work would help (a tip), or else one of the features it has, shown at
 * work in a short clip (a spotlight). What it has said lives in this browser,
 * like the other nudges.
 */
export function useTip(enabled = true): { offered: Offered | null; mute: () => void } {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [offered, setOffered] = useState<Offered | null>(null);

  useEffect(() => {
    // Disabled where there is nowhere to show it, so it is not recorded as offered.
    if (!enabled || !ready || isExampleWedding(raw)) return setOffered(null);
    const hidden = hiddenToolIds(doc);
    const today = todayIso();
    // Nobody wants a new feature in the final week.
    const date = readEventDate(raw);
    if (date && daysUntil(date, today) >= 0 && daysUntil(date, today) <= 7) return setOffered(null);
    const tips = readTipState(localStorage.getItem(keyOf("tips", weddingId)));
    const tip = chooseTip(summarise(raw), hidden, tips, today);
    if (tip.state !== tips) localStorage.setItem(keyOf("tips", weddingId), JSON.stringify(tip.state));
    if (tip.tip) return setOffered({ kind: "tips", tip: tip.tip, state: tip.state });
    // Today's slot went to a tip (now added or muted): a spotlight must not take its place.
    if (tip.state.today?.on === today) return setOffered(null);
    const spotlights = readTipState(localStorage.getItem(keyOf("spotlight", weddingId)));
    const spot = chooseSpotlight(new Set(TOOLS.map((t) => t.id).filter((id) => !hidden.has(id))), spotlights, today);
    if (spot.state !== spotlights) localStorage.setItem(keyOf("spotlight", weddingId), JSON.stringify(spot.state));
    setOffered(spot.spotlight && { kind: "spotlight", spotlight: spot.spotlight, state: spot.state });
  }, [enabled, ready, weddingId, raw, doc]);

  const mute = () => {
    if (!offered) return;
    const id = offered.kind === "tips" ? offered.tip.id : offered.spotlight.id;
    localStorage.setItem(keyOf(offered.kind, weddingId), JSON.stringify({ ...offered.state, muted: [...offered.state.muted, id] }));
    setOffered(null);
  };

  return { offered, mute };
}
