"use client";

import { useState } from "react";
import { X } from "lucide-react";

const SHOWN = 6;

/** Find guests by typing, and see who has been picked as chips that can each be taken off. */
export function GuestPicker({ guests, picked, onChange }: { guests: Array<{ id: string; name: string }>; picked: string[]; onChange: (ids: string[]) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const label = (name: string) => name || "Unnamed guest";
  const matches = q ? guests.filter((g) => !picked.includes(g.id) && label(g.name).toLowerCase().includes(q)) : [];
  const nameOf = (id: string) => guests.find((g) => g.id === id)?.name || "Unnamed guest";

  return (
    <div aria-label="Which guests" role="group">
      {picked.length > 0 ? (
        <ul className="mb-1.5 flex flex-wrap gap-1.5">
          {picked.map((id) => (
            <li key={id} className="flex items-center gap-1 rounded-full bg-gold/20 py-0.5 pl-2.5 pr-1 text-xs">
              {nameOf(id)}
              <button type="button" aria-label={`Remove ${nameOf(id)}`} onClick={() => onChange(picked.filter((p) => p !== id))} className="grid size-4 place-items-center rounded-full hover:bg-gold/30">
                <X size={10} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search for a guest…"
        aria-label="Search guests"
        className="w-full rounded-lg border border-charcoal/15 bg-white px-2 py-1 text-sm text-charcoal"
      />
      {q ? (
        matches.length > 0 ? (
          <ul className="mt-1 space-y-0.5">
            {matches.slice(0, SHOWN).map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => { onChange([...picked, g.id]); setQuery(""); }} className="w-full rounded px-2 py-0.5 text-left text-sm hover:bg-gold/10">
                  {label(g.name)}
                </button>
              </li>
            ))}
            {matches.length > SHOWN ? <li className="px-2 text-xs text-slate">{matches.length - SHOWN} more. Keep typing to narrow it down.</li> : null}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-slate">No one else matches.</p>
        )
      ) : null}
    </div>
  );
}
