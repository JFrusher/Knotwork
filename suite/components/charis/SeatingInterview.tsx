"use client";

import { useState } from "react";
import { planAction } from "@/lib/assistant/actions";
import { MessageCircleQuestion } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { answerQuestion, briefWrite, readSeatingBrief } from "@/lib/seating/brief";
import { groupingReport, type Finding } from "@/lib/seating/grouping";
import { nextQuestion, rulesFor } from "@/lib/seating/questions";
import { pairGuests } from "@/lib/guests/edit";
import { ActionCard } from "./ActionCard";
import { BriefBox } from "./BriefBox";

/** Two guests who must not share a table, added the way Seating adds a rule. */
function Feud({ guests }: { guests: Array<{ id: string; name: string }> }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [error, setError] = useState<string | null>(null);
  const apart = () => {
    try {
      const { raw, setSlices } = useKnotworkStore.getState();
      const next = pairGuests({ guests: raw["guests"] as Record<string, unknown>, seating: raw["seating"] as Record<string, unknown> }, "apart", a, b);
      setSlices([["seating", next.seating]], { label: "Charis: kept two guests apart" });
      setError(null);
      setA("");
      setB("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.");
    }
  };
  const pick = (label: string, value: string, set: (id: string) => void) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-charcoal/15 bg-white px-2 py-1">
      <option value="">{label}…</option>
      {guests.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  );
  return (
    <div className="mt-3 border-t border-charcoal/10 pt-2">
      <p className="text-xs text-slate">Anyone who must never share a table?</p>
      <div className="mt-1 flex items-center gap-2">
        {pick("First guest", a, setA)}
        {pick("Second guest", b, setB)}
        <button type="button" onClick={apart} className="rounded-full border border-gold/40 bg-white px-3 py-1 text-xs transition hover:border-gold">Keep apart</button>
      </div>
      {error ? <p role="alert" className="mt-1 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function headsUp(finding: Finding, groupName: (id: string) => string): string {
  switch (finding.kind) {
    case "ungrouped": return `${plural(finding.guestIds.length, "guest is", "guests are")} in no group yet, so I can't tell who belongs together.`;
    case "oversize": return `${groupName(finding.groupId)} has ${finding.size} guests, more than the ${finding.tableSeats} seats at your biggest table. I'll split it across neighbouring tables.`;
    case "singleton": return `${groupName(finding.groupId)} has only one guest in it.`;
    case "orphan-subgroup": return "A subgroup belongs to a group that has gone.";
  }
}

/**
 * Charis's seating questions, one at a time. Her grouping findings come first
 * as heads-up lines (she never edits groups). Each answer is saved at once;
 * when none is left she shows her seating plan.
 */
export function SeatingInterview({ onDone }: { onDone?: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [guestIds, setGuestIds] = useState<string[]>([]);
  const [zoneId, setZoneId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const brief = readSeatingBrief(doc);
  const seating = readSeating(doc);
  const guests = readGuests(doc);
  const coming = Object.values(guests).filter(isComing).sort((a, b) => guestName(a).localeCompare(guestName(b)));
  const zones = Object.values(seating.zones);
  const question = nextQuestion(brief);

  if (!question) {
    const seated = coming.some((g) => g.assignedTableId !== null);
    const id = seated ? "reseat-all" : "seat-unseated";
    // Nothing to move: the card has nothing to show, so say so, and keep the answers in reach.
    if (!planAction(id, doc)) {
      return (
        <div className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
          <p>Your answers are saved. The seating already fits them, so nothing needs to move.</p>
          <BriefBox />
        </div>
      );
    }
    return <ActionCard id={id} />;
  }

  const groupName = (id: string) => seating.groups[id]?.name ?? "A group";
  const needsZone = question.pick === "zone-and-guests";
  const answer = (choice: string) => {
    try {
      const rules = rulesFor(question, choice, { guestIds, zoneId });
      const { raw, setSlices } = useKnotworkStore.getState();
      setSlices([briefWrite(raw, answerQuestion(brief, question.id, choice, rules))], { label: "Charis: saved your seating answers" });
      setGuestIds([]);
      setZoneId("");
      setError(null);
      if (!nextQuestion(readSeatingBrief(useKnotworkStore.getState().doc))) onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.");
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
      {groupingReport(doc).map((f, i) => (
        <p key={i} className="mb-1.5 text-xs text-slate">Heads up: {headsUp(f, groupName)}</p>
      ))}
      <p className="flex items-center gap-1.5 font-medium">
        <MessageCircleQuestion size={14} className="text-gold" aria-hidden /> {question.ask}
      </p>
      {question.pick ? (
        <div className="mt-2 space-y-2">
          {needsZone ? (
            zones.length > 0 ? (
              <select aria-label="Which zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="w-full rounded-lg border border-charcoal/15 bg-white px-2 py-1">
                <option value="">Which zone…</option>
                {zones.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
              </select>
            ) : (
              <p className="text-xs text-slate">Draw a zone on the floor plan first to answer this one.</p>
            )
          ) : null}
          <ul aria-label="Which guests" className="max-h-32 space-y-0.5 overflow-y-auto">
            {coming.map((g) => (
              <li key={g.id}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={guestIds.includes(g.id)} onChange={(e) => setGuestIds(e.target.checked ? [...guestIds, g.id] : guestIds.filter((id) => id !== g.id))} />
                  {guestName(g)}
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {question.choices.filter((c) => !(needsZone && zones.length === 0 && c.id === "yes")).map((c) => (
          <button key={c.id} type="button" onClick={() => answer(c.id)} className="rounded-full border border-gold/40 bg-white px-3 py-1 text-xs text-charcoal transition hover:border-gold">
            {c.label}
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="mt-2 text-xs text-red-700">{error}</p> : null}
      <BriefBox />
      <Feud guests={coming.map((g) => ({ id: g.id, name: guestName(g) }))} />
    </div>
  );
}
