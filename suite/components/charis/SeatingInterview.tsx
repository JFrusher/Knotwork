"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { planAction, seatingOffer } from "@/lib/assistant/actions";
import { useNewSeating } from "@/lib/seating/useNewSeating";
import { MessageCircleQuestion } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { answerQuestion, briefWrite, readSeatingBrief } from "@/lib/seating/brief";
import { GuestPicker } from "./GuestPicker";
import { groupingReport, type Finding } from "@/lib/seating/grouping";
import { nextQuestion, rulesFor } from "@/lib/seating/questions";
import { pairGuests } from "@/lib/guests/edit";
import { useStore as useSeatingStore } from "@/apps/seating/store/useStore";
import { ActionCard } from "./ActionCard";
import { BriefBox } from "./BriefBox";
import { SeatingThinking } from "./SeatingThinking";
import { useEveningOnly } from "@/lib/rsvp/useEveningOnly";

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

const list = (items: string[], max = 3) => {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  const all = rest > 0 ? [...shown, `${rest} more`] : shown;
  return all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]!;
};

/** The findings as suggestions, one line per kind however many there are, each saying what to do or what I will do. */
function suggestions(findings: Finding[], groupName: (id: string) => string, guestLabel: (id: string) => string): string[] {
  const lines: string[] = [];
  for (const f of findings) {
    if (f.kind === "ungrouped") {
      const n = f.guestIds.length;
      lines.push(`${list(f.guestIds.map(guestLabel))} ${n === 1 ? "isn't" : "aren't"} in a group yet. Add them to a group so they sit with the right people.`);
    }
  }
  const oversize = findings.filter((f): f is Extract<Finding, { kind: "oversize" }> => f.kind === "oversize");
  if (oversize.length > 0) {
    const seats = oversize[0]!.tableSeats;
    const many = oversize.length > 1;
    lines.push(`${list(oversize.map((f) => `${groupName(f.groupId)} (${f.size})`), 6)} ${many ? "are" : "is"} bigger than your largest table (${seats} seats), so I'll spread ${many ? "them" : "it"} across neighbouring tables.`);
  }
  const orphans = findings.filter((f) => f.kind === "orphan-subgroup").length;
  if (orphans > 0) lines.push(`${orphans} old ${orphans === 1 ? "subgroup belongs" : "subgroups belong"} to groups that have been deleted. You can tidy ${orphans === 1 ? "it" : "them"} up in Groups.`);
  const single = findings.filter((f): f is Extract<Finding, { kind: "singleton" }> => f.kind === "singleton");
  if (single.length > 0) lines.push(`${list(single.map((f) => groupName(f.groupId)))} ${single.length === 1 ? "has" : "each have"} only one guest. Add more, or leave it.`);
  return lines;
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
  // A question that makes a rule is answered in steps: the area first, drawn or chosen so it exists, then who.
  const [engaged, setEngaged] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [thought, setThought] = useState(false);
  // Chosen once, when she has thought: seating the guests changes which one fits, and the card must stay the same one to show its Undo.
  const [planId, setPlanId] = useState<"seat-unseated" | "reseat-all">("seat-unseated");
  const cardShown = useRef(false);
  const newSeating = useNewSeating((s) => s.on);
  const zonesBefore = useRef<Set<string>>(new Set());
  const tool = useSeatingStore((s) => s.activeTool);
  const router = useRouter();
  const pathname = usePathname();

  const brief = readSeatingBrief(doc);
  const seating = readSeating(doc);
  const guests = readGuests(doc);
  const evening = useEveningOnly();
  const coming = Object.values(guests).filter((g) => isComing(g) && !evening.has(g.id)).sort((a, b) => guestName(a).localeCompare(guestName(b)));
  const zones = Object.values(seating.zones);
  const question = nextQuestion(brief);

  // The area just drawn is the one chosen. Leaving the tool with nothing drawn is a cancel.
  useEffect(() => {
    if (!drawing) return;
    const drawn = zones.find((z) => !zonesBefore.current.has(z.id));
    if (drawn) {
      setZoneId(drawn.id);
      setDrawing(false);
    } else if (tool !== "zone") setDrawing(false);
  }, [drawing, zones, tool]);

  // The zone tool is ours while drawing: cancelled, finished or unmounted, give the floor plan its pointer back.
  useEffect(() => {
    if (!drawing) return;
    return () => {
      const seatingStore = useSeatingStore.getState();
      if (seatingStore.activeTool === "zone") seatingStore.setActiveTool("select");
    };
  }, [drawing]);

  if (!question && !thought) {
    return (
      <SeatingThinking
        onDone={() => {
          setPlanId(coming.some((g) => g.assignedTableId !== null) ? "reseat-all" : "seat-unseated");
          setThought(true);
        }}
      />
    );
  }
  if (!question) {
    // Planned in the background, the card itself waits for the plan; it only has to be worth making.
    if (newSeating ? seatingOffer(planId, doc) : planAction(planId, doc)) cardShown.current = true;
    // Once shown, the card stays: applying the plan leaves nothing to move, and it holds the success message and Undo.
    if (!cardShown.current) {
      return (
        <div className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
          <p>
            {Object.keys(seating.tables).length === 0
              ? "Your answers are saved. There are no tables on the floor plan yet, so there is nothing to seat anyone at. Add some, then ask me again."
              : "Your answers are saved. The seating already fits them, so nothing needs to move."}
          </p>
          <BriefBox />
        </div>
      );
    }
    return <ActionCard id={planId} />;
  }

  const groupName = (id: string) => seating.groups[id]?.name ?? "A group";
  const needsZone = question.pick === "zone-and-guests";
  const answer = (choice: string) => {
    try {
      const rules = rulesFor(question, choice, { guestIds, zoneId });
      const { raw, setSlices } = useKnotworkStore.getState();
      setSlices([briefWrite(raw, answerQuestion(brief, question.id, choice, rules))], { label: "Charis: saved your seating answers" });
      leave();
      if (!nextQuestion(readSeatingBrief(useKnotworkStore.getState().doc))) onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.");
    }
  };

  const draw = () => {
    zonesBefore.current = new Set(zones.map((z) => z.id));
    setDrawing(true);
    useSeatingStore.getState().setActiveTool("zone");
    if (pathname !== "/seating") router.push("/seating");
  };
  const rename = (label: string) => {
    const { raw, doc: now, setSlices } = useKnotworkStore.getState();
    const zone = readSeating(now).zones[zoneId];
    const name = label.trim();
    if (!zone || !name) return;
    const seatingRaw = raw["seating"] as { zones: Record<string, object> };
    // The stored zone, not the read one: reading leaves out fields such as the shape.
    setSlices([["seating", { ...seatingRaw, zones: { ...seatingRaw.zones, [zoneId]: { ...seatingRaw.zones[zoneId], label: name } } }]], { label: "Charis: named a zone" });
  };
  const leave = () => {
    setEngaged(false);
    setDrawing(false);
    setZoneId("");
    setGuestIds([]);
    setError(null);
  };
  const near = question.id === "access" ? "near" : "away from";
  const chosen = zones.find((z) => z.id === zoneId);

  return (
    <div className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
      {suggestions(groupingReport(doc), groupName, (id) => (guests[id] ? guestName(guests[id]) : "A guest")).map((line) => (
        <p key={line} className="mb-1.5 text-xs text-slate">Suggestion: {line}</p>
      ))}
      <p className="flex items-center gap-1.5 font-medium">
        <MessageCircleQuestion size={14} className="text-gold" aria-hidden /> {question.ask}
      </p>
      {question.pick && engaged ? (
        <div className="mt-2 space-y-2">
          {needsZone && !chosen ? (
            <div>
              <p className="text-xs text-slate">First, the area. Choose one you have drawn, or draw it now.</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {zones.map((z) => (
                  <button key={z.id} type="button" onClick={() => { setDrawing(false); setZoneId(z.id); }} className="rounded-full border border-gold/40 bg-white px-3 py-1 text-xs transition hover:border-gold">
                    {z.label}
                  </button>
                ))}
                <button type="button" onClick={draw} disabled={drawing} className="rounded-full bg-charcoal px-3 py-1 text-xs text-parchment transition hover:bg-slate disabled:opacity-50">
                  Draw a new area
                </button>
              </div>
              {drawing ? <p className="mt-1.5 text-xs text-slate">Click and drag on the floor plan to draw it. Esc to cancel.</p> : null}
            </div>
          ) : null}
          {needsZone && chosen ? (
            <label className="flex items-center gap-2 text-xs text-slate">
              What is this area called?
              <input
                key={chosen.id}
                defaultValue={chosen.label}
                onBlur={(e) => rename(e.target.value)}
                aria-label="Area name"
                className="min-w-0 flex-1 rounded-lg border border-charcoal/15 bg-white px-2 py-1 text-sm text-charcoal"
              />
            </label>
          ) : null}
          {!needsZone || chosen ? (
            <div>
              <p className="text-xs text-slate">{needsZone ? `Who should sit ${near} ${chosen!.label}?` : "Who must sit there?"}</p>
              <GuestPicker guests={coming.map((g) => ({ id: g.id, name: guestName(g) }))} picked={guestIds} onChange={setGuestIds} />
              <button type="button" onClick={() => answer("yes")} className="mt-2 rounded-full bg-charcoal px-4 py-1.5 text-xs text-parchment transition hover:bg-slate">
                Save
              </button>
            </div>
          ) : null}
          <button type="button" onClick={leave} className="text-xs text-slate underline underline-offset-2 hover:text-charcoal">Back</button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {question.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => (question.pick && c.id === "yes" ? setEngaged(true) : answer(c.id))}
              className="rounded-full border border-gold/40 bg-white px-3 py-1 text-xs text-charcoal transition hover:border-gold"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      {error ? <p role="alert" className="mt-2 text-xs text-red-700">{error}</p> : null}
      <BriefBox />
      <Feud guests={coming.map((g) => ({ id: g.id, name: guestName(g) }))} />
    </div>
  );
}
