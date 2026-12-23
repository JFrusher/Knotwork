"use client";

import { useEffect, useState } from "react";
import { Button, TextField } from "@/components/ui/controls";
import { makePlace, placeGuests, type GuestSlices, type NewPlace } from "@/lib/guests/edit";
import { householdQuestion, seatingQuestion, type Question } from "@/lib/guests/questions";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** What has been waved away lives in this browser, like the other nudges. */
const keyOf = (weddingId: string | null) => `knotwork.questions.${weddingId ?? "device"}`;

/** One question at a time about who is who, with the word for it said after it is answered. */
export function FirstQuestions({ about }: { about: "households" | "seating" }) {
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  // Null until read, so nothing already waved away flashes up.
  const [skipped, setSkipped] = useState<ReadonlySet<string> | null>(null);
  const [learnt, setLearnt] = useState("");
  useEffect(() => setSkipped(new Set(JSON.parse(localStorage.getItem(keyOf(weddingId)) ?? "[]") as string[])), [weddingId]);

  if (!ready || !skipped) return null;
  const all = `${about}:off`;
  const question = skipped.has(all) ? null : (about === "households" ? householdQuestion : seatingQuestion)(doc, skipped);
  if (!question && !learnt) return null;

  const skip = (key: string) => {
    // Read again: another tab may have waved something away since.
    const next = new Set([...(JSON.parse(localStorage.getItem(keyOf(weddingId)) ?? "[]") as string[]), key]);
    localStorage.setItem(keyOf(weddingId), JSON.stringify([...next]));
    setSkipped(next);
    setLearnt("");
  };
  const put = (place: NewPlace, ids: readonly string[], said: string) => {
    const state = useKnotworkStore.getState();
    const made = makePlace({ guests: (state.raw["guests"] ?? {}) as GuestSlices["guests"], seating: (state.raw["seating"] ?? {}) as GuestSlices["seating"] }, place);
    const next = placeGuests(made.slices, ids, made.id);
    state.setSlices([["guests", next.guests], ["seating", next.seating]], { label: "groups and households" });
    setLearnt(said);
  };

  return (
    <section aria-label="A question about your guests" className="my-3 rounded-lg border border-gold/50 bg-parchment px-4 py-3 text-sm text-charcoal">
      {learnt ? <p role="status" className="mb-2 rounded bg-gold/15 px-2 py-1">{learnt}</p> : null}
      {question?.kind === "household" ? (
        <>
          <p className="font-medium">Should these get one invitation?</p>
          <p className="mt-1">{question.names.join(", ")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button onClick={() => put({ kind: "family", name: question.surname, inside: "" }, question.ids, "That is a household: they share one invitation.")}>Yes, together</Button>
            <Button onClick={() => skip(question.key)}>No, separately</Button>
            <Button onClick={() => skip(all)}>Stop asking</Button>
          </div>
        </>
      ) : question ? (
        <Pick key={question.key} question={question} onPick={put} onSkip={() => skip(question.key)} />
      ) : null}
    </section>
  );
}

function Pick({ question, onPick, onSkip }: { question: Exclude<Question, { kind: "household" }>; onPick: (place: NewPlace, ids: readonly string[], said: string) => void; onSkip: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const group = question.kind === "group";
  // Only who is still listed: someone ticked can have been moved since.
  const chosen = question.people.filter((p) => ticked.has(p.id)).map((p) => p.id);
  const ready = chosen.length > 0 && (!group || name.trim() !== "");
  return (
    <>
      <p className="font-medium">{group ? "Who do you want seated near each other?" : `${question.group} has ${question.people.length} people. Your tables seat ${question.seats}. Who is closest?`}</p>
      {open ? (
        <>
          <ul className="mt-2 max-h-48 overflow-y-auto">
            {question.people.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-7 items-center gap-2">
                  <input type="checkbox" checked={ticked.has(p.id)} onChange={() => setTicked((was) => new Set(was.has(p.id) ? [...was].filter((id) => id !== p.id) : [...was, p.id]))} />
                  {p.name}
                </label>
              </li>
            ))}
          </ul>
          {group ? <TextField label="Name for them" value={name} onChange={setName} placeholder="Work" /> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              disabled={!ready}
              onClick={() =>
                question.kind === "group"
                  ? onPick({ kind: "group", name, inside: "" }, chosen, "That is a group, for seating. It does not change who shares an invitation.")
                  : onPick({ kind: "subgroup", name: `${question.group}, closest`, inside: question.groupId }, chosen, "That is a subgroup: the people in a group who most want one table.")
              }
            >
              {group ? "Seat them near each other" : "Keep these together"}
            </Button>
            <Button onClick={onSkip}>Skip</Button>
          </div>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={() => setOpen(true)}>Choose people</Button>
          <Button onClick={onSkip}>{group ? "Skip" : "Any mix is fine"}</Button>
        </div>
      )}
    </>
  );
}
