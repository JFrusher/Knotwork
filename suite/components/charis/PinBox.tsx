"use client";

import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { readSeatingBrief } from "@/lib/seating/brief";
import { pinGuests, pinsWrite, stalePins, unpinGuests } from "@/lib/seating/pins";
import { useEveningOnly } from "@/lib/rsvp/useEveningOnly";

const WHY = { declined: "they declined", "no such guest": "that guest is gone", "no such table": "that table is gone" } as const;

/**
 * Who is locked to which table. Charis never moves a pinned guest; pin a guest,
 * a family or a whole group, or let one go. Shown with her seating plans.
 */
export function PinBox() {
  const doc = useKnotworkStore((s) => s.doc);
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState("");
  const [table, setTable] = useState("");
  const [error, setError] = useState<string | null>(null);

  const guests = readGuests(doc);
  const seating = readSeating(doc);
  const pins = readSeatingBrief(doc).pins;
  const stale = new Map(stalePins(doc).map((p) => [p.guestId, p.why]));
  const evening = useEveningOnly();
  const coming = Object.values(guests).filter((g) => isComing(g) && !evening.has(g.id));
  const tables = Object.values(seating.tables).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

  const write = (label: string, next: Record<string, string>) => {
    const { raw, setSlices } = useKnotworkStore.getState();
    setSlices([pinsWrite(raw, next)], { label });
  };

  const pin = () => {
    const [kind, id] = who.split(":");
    const ids = kind === "group" ? coming.filter((g) => g.groupId === id) : kind === "subgroup" ? coming.filter((g) => g.subgroupId === id) : kind === "family" ? coming.filter((g) => g.familyId === id) : coming.filter((g) => g.id === id);
    if (!id || !table || ids.length === 0) return setError("Choose who to pin and the table.");
    const result = pinGuests(doc, ids.map((g) => g.id), table);
    if (!result.ok) return setError(result.reason);
    setError(null);
    write("Charis: pinned guests to a table", result.brief.pins);
  };
  const unpin = (id: string) => write("Charis: unpinned a guest", unpinGuests(doc, [id]).pins);

  return (
    <div className="mt-3 rounded-xl border border-charcoal/10 bg-white/60 px-3 py-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 text-left text-sm text-charcoal">
        <Pin size={13} className="text-gold" aria-hidden />
        Pins ({Object.keys(pins).length})
      </button>
      {open ? (
        <div className="mt-2 space-y-2 text-sm">
          <p className="text-xs text-slate">Pinned guests stay where they are pinned, however often I re-seat.</p>
          {Object.keys(pins).length > 0 ? (
            <ul className="space-y-1">
              {Object.entries(pins).map(([id, tableId]) => {
                const name = guests[id] ? guestName(guests[id]) : "A guest who is gone";
                const why = stale.get(id);
                return (
                  <li key={id} className="flex items-center justify-between gap-2">
                    <span className={why ? "text-slate line-through" : "text-charcoal"}>
                      {name} → {seating.tables[tableId]?.label ?? "a table that is gone"}
                      {why ? ` (${WHY[why]}, so I ignore it)` : ""}
                    </span>
                    <button type="button" aria-label={why ? `Remove pin for ${name}` : `Unpin ${name}`} onClick={() => unpin(id)} className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs text-slate transition hover:text-charcoal">
                      <PinOff size={12} aria-hidden />
                      {why ? "Remove" : "Unpin"}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Pin who" value={who} onChange={(e) => setWho(e.target.value)} className="min-w-0 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm">
              <option value="">Who…</option>
              <optgroup label="Groups">
                {Object.values(seating.groups).filter((g) => coming.some((x) => x.groupId === g.id)).map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name}</option>)}
              </optgroup>
              <optgroup label="Subgroups">
                {Object.values(seating.subgroups).filter((s) => coming.some((x) => x.subgroupId === s.id)).map((s) => <option key={s.id} value={`subgroup:${s.id}`}>{s.name}</option>)}
              </optgroup>
              <optgroup label="Households">
                {Object.values(seating.families).filter((f) => coming.some((x) => x.familyId === f.id)).map((f) => <option key={f.id} value={`family:${f.id}`}>{f.name}</option>)}
              </optgroup>
              <optgroup label="Guests">
                {coming.map((g) => <option key={g.id} value={`guest:${g.id}`}>{guestName(g)}</option>)}
              </optgroup>
            </select>
            <select aria-label="to table" value={table} onChange={(e) => setTable(e.target.value)} className="min-w-0 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm">
              <option value="">Table…</option>
              {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <button type="button" onClick={pin} className="rounded-full bg-charcoal px-3 py-1 text-sm text-parchment transition hover:bg-slate">
              Pin
            </button>
          </div>
          {error ? <p role="alert" className="text-xs text-warn">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
