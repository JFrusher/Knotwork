"use client";

import { useState } from "react";
import { Button, Check, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { sideLabel } from "@/lib/model/partners";
import { readSeating } from "@/lib/model/slices";
import { MAX_QUESTIONS, QUESTION_TYPES, type RsvpEvent, type RsvpQuestion } from "@/lib/rsvp/settings";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

const TYPE_LABEL: Record<(typeof QUESTION_TYPES)[number], string> = {
  text: "Short answer",
  long: "Long answer",
  yesno: "Yes or no",
  one: "Pick one",
  many: "Pick any",
};

/** The choices a question gives, which is what a later question can depend on. */
const choicesOf = (q: RsvpQuestion) => (q.type === "yesno" ? ["Yes", "No"] : q.type === "one" || q.type === "many" ? q.options : []);

/** "Who is it asked of" as one value a select can hold, and back. */
const forValue = (q: RsvpQuestion) => (q.for.kind === "event" ? `event:${q.for.id}` : q.for.kind === "side" ? q.for.side : q.for.kind === "all" ? "all" : `${q.for.kind}:${q.for.id}`);
const forFrom = (v: string): RsvpQuestion["for"] => {
  if (v === "all") return { kind: "all" };
  if (v === "a" || v === "b") return { kind: "side", side: v };
  const [kind, id = ""] = v.split(":");
  return kind === "event" ? { kind: "event", id } : { kind: "group", id };
};

/** Keeps the raw text so a trailing newline survives while typing; the parsed list goes up on every change. */
function ChoicesField({ options, onChange }: { options: string[]; onChange: (next: string[]) => void }) {
  const [text, setText] = useState(options.join("\n"));
  return (
    <>
    <TextArea
      label="The choices, one per line"
      rows={3}
      value={text}
      onChange={(next) => {
        setText(next);
        onChange(next.split("\n").map((o) => o.trim()).filter(Boolean).slice(0, 12));
      }}
    />
    {text.split("\n").filter((o) => o.trim()).length > 12 && <p role="alert" className="text-xs text-red-700">Only the first 12 choices are kept.</p>}
    </>
  );
}

/** The couple's own questions, edited in place. Nothing is saved until the whole link is. */
export function RsvpQuestionsEditor({ questions, events, onChange }: { questions: RsvpQuestion[]; events: RsvpEvent[]; onChange: (next: RsvpQuestion[]) => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const groups = Object.values(readSeating(doc).groups);
  const edit = (i: number, change: Partial<RsvpQuestion>) => onChange(questions.map((q, j) => (j === i ? { ...q, ...change } : q)));

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate">Anything else you want to know, up to {MAX_QUESTIONS} questions: a song request, how they are getting there, how they know you. Guests who say no are not asked them.</p>
      {questions.map((q, i) => {
        const earlier = questions.slice(0, i).filter((e) => choicesOf(e).length > 0);
        const dependsOn = earlier.find((e) => e.id === q.showIf?.questionId);
        return (
          <div key={q.id} className="space-y-2 rounded border border-charcoal/10 p-3">
            <TextField label={`Question ${i + 1}`} value={q.text} onChange={(text) => edit(i, { text })} />
            <TextField label="Help text (optional)" value={q.help} onChange={(help) => edit(i, { help })} />
            <SelectField label="Kind of answer" value={q.type} onChange={(type) => edit(i, { type })} options={QUESTION_TYPES.map((value) => ({ value, label: TYPE_LABEL[value] }))} />
            {q.type === "one" || q.type === "many" ? (
              <ChoicesField options={q.options} onChange={(options) => onChange(questions.map((x, j) => (j === i ? { ...x, options } : x.showIf?.questionId === q.id && !options.includes(x.showIf.equals) ? { ...x, showIf: null } : x)))} />
            ) : null}
            <Check label="They must answer it" checked={q.required} onChange={(required) => edit(i, { required })} />
            <SelectField
              label="Who is asked"
              value={forValue(q)}
              onChange={(v) => edit(i, { for: forFrom(v) })}
              options={[
                { value: "all", label: "Everyone" },
                { value: "a", label: sideLabel("a", doc.event) },
                { value: "b", label: sideLabel("b", doc.event) },
                ...groups.map((g) => ({ value: `group:${g.id}`, label: `Group: ${g.name}` })),
                ...events.map((e) => ({ value: `event:${e.id}`, label: `Invited to ${e.name || "an event"}` })),
              ]}
            />
            {earlier.length > 0 ? (
              <>
                <SelectField
                  label="Show only if an earlier answer is…"
                  value={q.showIf?.questionId ?? ""}
                  onChange={(id) => edit(i, { showIf: id ? { questionId: id, equals: choicesOf(earlier.find((e) => e.id === id)!)[0] ?? "" } : null })}
                  options={[{ value: "", label: "Always show" }, ...earlier.map((e) => ({ value: e.id, label: e.text || "Untitled question" }))]}
                />
                {dependsOn ? (
                  <SelectField label="…this" value={q.showIf?.equals ?? ""} onChange={(equals) => edit(i, { showIf: { questionId: dependsOn.id, equals } })} options={choicesOf(dependsOn).map((c) => ({ value: c, label: c }))} />
                ) : null}
              </>
            ) : null}
            {q.type === "one" && groups.length > 0 ? (
              <div className="space-y-1">
                <p className="text-xs text-slate">Put a guest who is not in a group yet into one, by their choice. Leave it as “No group” to do nothing.</p>
                {q.options.map((option) => (
                  <SelectField
                    key={option}
                    label={option}
                    value={q.groups[option] ?? ""}
                    onChange={(id) => edit(i, { groups: Object.fromEntries(Object.entries({ ...q.groups, [option]: id }).filter(([, g]) => g)) })}
                    options={[{ value: "", label: "No group" }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
                  />
                ))}
              </div>
            ) : null}
            <Button tone="danger" onClick={() => onChange(questions.filter((_, j) => j !== i).map((e) => (e.showIf?.questionId === q.id ? { ...e, showIf: null } : e)))}>Remove question {i + 1}</Button>
          </div>
        );
      })}
      {questions.length < MAX_QUESTIONS ? (
        <Button onClick={() => onChange([...questions, { id: crypto.randomUUID(), text: "", help: "", type: "text", options: [], required: false, for: { kind: "all" }, showIf: null, groups: {} }])}>Add a question</Button>
      ) : null}
    </div>
  );
}
