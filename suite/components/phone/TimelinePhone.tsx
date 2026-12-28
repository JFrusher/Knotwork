"use client";

import { ToolUndo } from "@/components/shell/ToolUndo";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { hhmm } from "@/lib/dates";
import { readTimeline, resolvedDay } from "@/lib/model/slices";
import { useWriters } from "@/lib/model/useSuite";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { addBlock, patchBlock, removeBlock } from "./timelineEdits";
import { venuePlaces } from "@/apps/timeline/state/roomPlaces";

const FIELD = "min-h-11 rounded border border-charcoal/15 bg-parchment px-2 text-base text-charcoal focus:border-gold";

const minutes = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h! * 60 + m!;
};

/** The day on a phone: each moment in order, its time, name, place and length, all editable. */
export function TimelinePhone() {
  const timeline = useKnotworkStore((s) => readTimeline(s.doc));
  const day = useKnotworkStore((s) => resolvedDay(s.doc));
  const doc = useKnotworkStore((s) => s.doc);
  const places = useMemo(() => venuePlaces(doc), [doc]);
  const { setTimeline } = useWriters();
  // Always from the latest, so two quick edits never undo each other.
  const latest = () => readTimeline(useKnotworkStore.getState().doc);
  const byId = new Map(timeline.blocks.map((block) => [block.id, block]));
  const rows = [...day].sort((a, b) => a.startMin - b.startMin);
  const end = rows.at(-1)?.contentEndMin ?? 12 * 60;
  const [openId, setOpenId] = useState<string | null>(null);
  const add = () => {
    const next = addBlock(latest(), end);
    setTimeline(next, { label: "adding a moment" });
    setOpenId(next.blocks.at(-1)!.id);
  };

  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-28">
      <ToolUndo />
      <h1 className="text-2xl">The day</h1>
      <p className="mt-1 text-sm text-slate">Open a moment to change it. A time you type pins it there. The full Timeline, with lanes and the run sheet, is on a wider screen.</p>
      <ol className="mt-5 divide-y divide-charcoal/10 rounded-xl border border-charcoal/10 bg-white">
        {rows.map((row) => {
          const block = byId.get(row.id);
          if (!block) return null;
          const name = block.label || "this moment";
          return (
            <li key={row.id}>
              <button type="button" aria-expanded={openId === row.id} onClick={() => setOpenId(openId === row.id ? null : row.id)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left">
                <span className="w-11 shrink-0 text-sm text-slate tabular-nums">{hhmm(row.startMin)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-charcoal">{name}</span>
                  <span className="block truncate text-xs text-slate">{[block.location, `${block.durationMin} min`].filter(Boolean).join(" · ")}</span>
                </span>
                {openId === row.id ? <ChevronDown size={16} aria-hidden className="shrink-0 text-slate" /> : <ChevronRight size={16} aria-hidden className="shrink-0 text-slate" />}
              </button>
              {openId === row.id ? (
                <div className="px-3 pb-3">
                <div className="flex gap-2">
                  <input
                    type="time"
                    aria-label={`When ${name} starts`}
                    value={hhmm(row.startMin)}
                    onChange={(event) => event.target.value && setTimeline(patchBlock(latest(), row.id, { anchorMin: minutes(event.target.value) }), { label: "a time" })}
                    className={`${FIELD} w-[8.5rem] shrink-0`}
                  />
                  <input
                    aria-label="What happens"
                    value={block.label}
                    onChange={(event) => setTimeline(patchBlock(latest(), row.id, { label: event.target.value }), { label: "a moment's name" })}
                    className={`${FIELD} min-w-0 flex-1`}
                  />
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    aria-label={`Where ${name} is`}
                    placeholder="Where"
                    list="venue-places"
                    value={block.location}
                    onChange={(event) => setTimeline(patchBlock(latest(), row.id, { location: event.target.value }), { label: "a place" })}
                    className={`${FIELD} min-w-0 flex-1`}
                  />
                  <label className="flex shrink-0 items-center gap-1 text-sm text-slate">
                    <input
                      type="number"
                      min={0}
                      step={5}
                      inputMode="numeric"
                      aria-label={`How long ${name} lasts, in minutes`}
                      value={block.durationMin}
                      onChange={(event) => setTimeline(patchBlock(latest(), row.id, { durationMin: Math.max(0, Number(event.target.value) || 0) }), { label: "a length" })}
                      className={`${FIELD} w-20`}
                    />
                    min
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() => setTimeline(removeBlock(latest(), row.id), { label: "removing a moment" })}
                    className="grid min-h-11 min-w-11 place-items-center rounded border border-charcoal/10 text-slate hover:border-gold hover:text-charcoal"
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <datalist id="venue-places">
        {places.map((place) => (
          <option key={place} value={place} />
        ))}
      </datalist>
      <button
        type="button"
        onClick={add}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-charcoal px-4 text-sm text-parchment"
      >
        <Plus size={16} aria-hidden /> Add a moment at {hhmm(end)}
      </button>
    </div>
  );
}
