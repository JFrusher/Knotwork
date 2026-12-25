"use client";

import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/Confirm";
import { Button, SelectField, TextField } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { readTimeline } from "@/lib/model/slices";
import { addToNotes, type Question, type Questions as Read } from "@/lib/questions/questions";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

/** On a planned wedding's front page: the planner asks, the couple answer, and an answer can join the running order. */
export function Questions() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const doc = useKnotworkStore((s) => s.doc);
  const [read, setRead] = useState<{ wedding: string; data: Read } | null>(null);
  // Keyed by question id; "new" is the planner's next question.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  useWarnBeforeLeaving(Object.values(typed).some((text) => text.trim() !== ""));

  const load = useCallback(async (wedding: string) => {
    const client = browserClient();
    if (!client || !(await client.auth.getUser()).data.user) return;
    const response = await fetch(`/api/questions?wedding=${encodeURIComponent(wedding)}`);
    if (!response.ok) throw new Error("The questions could not be read.");
    setRead({ wedding, data: (await response.json()) as Read });
  }, []);

  useEffect(() => {
    if (weddingId) load(weddingId).catch((cause: unknown) => reportError(cause, "reading the planner's questions"));
  }, [weddingId, load]);

  if (!weddingId || read?.wedding !== weddingId || !read.data.planned) return null;
  const { role, questions } = read.data;
  const couple = role === "partner";
  if (couple && questions.length === 0) return null;
  const moments = readTimeline(doc).blocks.map((block) => ({ value: block.id, label: block.label }));

  async function send(method: "POST" | "PATCH" | "DELETE", body: object, key: string) {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch("/api/questions", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
      setTyped(({ [key]: _saved, ...rest }) => rest);
      await load(weddingId!);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(one: Question) {
    if (await confirm({ title: "Remove this question?", body: "Their answer goes with it.", action: "Remove" })) await send("DELETE", { id: one.id }, one.id);
  }

  function add(one: Question, blockId: string) {
    const { raw, setSlice } = useKnotworkStore.getState();
    try {
      setSlice("timeline", addToNotes((raw["timeline"] ?? {}) as Record<string, unknown>, blockId, `${one.question} ${one.answer}`));
      setAdded((was) => ({ ...was, [one.id]: true }));
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <section aria-labelledby="questions" className="mt-6 rounded-lg border border-charcoal/10 bg-stone/50 px-4 py-4">
      <h2 id="questions" className="font-display text-xl text-charcoal">
        {couple ? "Your planner is asking" : "Ask the couple"}
      </h2>
      <ul className="mt-2 divide-y divide-charcoal/10">
        {questions.map((one) => (
          <li key={one.id} className="space-y-2 py-2">
            <p className="text-sm font-medium text-charcoal">{one.question}</p>
            {couple ? (
              <>
                <TextField label={`Your answer to: ${one.question}`} value={typed[one.id] ?? one.answer ?? ""} onChange={(text) => setTyped((was) => ({ ...was, [one.id]: text }))} />
                <Button disabled={busy || !typed[one.id]?.trim()} onClick={() => void send("PATCH", { id: one.id, answer: typed[one.id] }, one.id)}>
                  {one.answer ? "Change answer" : "Send answer"}
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-slate">{one.answer ?? "Waiting for their answer."}</p>
                <div className="flex flex-wrap items-end gap-2">
                  {one.answer && moments.length > 0 ? (
                    added[one.id] ? (
                      <p role="status" className="text-sm text-charcoal">Added to the running order.</p>
                    ) : (
                      <SelectField label="Add the answer to the running order" value="" onChange={(id) => add(one, id)} options={[{ value: "", label: "Choose a moment" }, ...moments]} />
                    )
                  ) : null}
                  <Button disabled={busy} tone="danger" onClick={() => void remove(one)}>
                    Remove
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {couple ? null : (
        <div className="mt-2 space-y-2">
          <TextField label="New question" placeholder="What is your first dance song?" value={typed["new"] ?? ""} onChange={(text) => setTyped((was) => ({ ...was, new: text }))} />
          <Button disabled={busy || !typed["new"]?.trim()} onClick={() => void send("POST", { wedding: weddingId, question: typed["new"] }, "new")}>
            Ask
          </Button>
        </div>
      )}
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
