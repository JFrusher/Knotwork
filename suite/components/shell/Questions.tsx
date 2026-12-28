"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useConfirm } from "@/components/ui/Confirm";
import { Button, SelectField, TextField } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { newId } from "@/lib/model/ids";
import { readTimeline } from "@/lib/model/slices";
import { addToBudget, addToNotes, supplierNamed, type Question, type Questions as Read } from "@/lib/questions/questions";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { symbolOf } from "@/lib/money/pounds";
import { useCash } from "@/lib/money/useCash";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

const BLANK = [0, 1, 2];
const priced = (price: number | null, cash: (amount: number) => string) => (price === null ? "" : ` · ${cash(price)}`);

/** On a planned wedding's front page: the planner asks, the couple answer, and an answer can join the running order. */
export function Questions() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const doc = useKnotworkStore((s) => s.doc);
  const cash = useCash();
  const raw = useKnotworkStore((s) => s.raw);
  const [read, setRead] = useState<{ wedding: string; data: Read } | null>(null);
  // Keyed by question id; "new" is the planner's next question.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [problem, setProblem] = useState("");
  const [asking, setAsking] = useState(false);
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
  // A question can be removed from under them: keep the section up long enough to say so.
  if (couple && questions.length === 0 && !problem) return null;
  const moments = readTimeline(doc).blocks.map((block) => ({ value: block.id, label: block.label }));

  const crew = (raw["crew"] ?? {}) as Record<string, unknown>;
  const offered = BLANK.flatMap((i) => {
    const label = typed[`label${i}`]?.trim();
    const price = typed[`price${i}`]?.trim();
    return label ? [{ label, price: price ? Number(price) : null }] : [];
  });
  // One choice is no choice, and a price has to be a number.
  const unfinished = offered.length === 1 || new Set(offered.map((o) => o.label)).size < offered.length || offered.some((o) => Number.isNaN(o.price));

  async function ask() {
    const sent = await send("POST", { wedding: weddingId, question: typed["new"], options: offered.length > 0 ? offered : null }, "new");
    if (sent) setTyped({});
  }

  async function send(method: "POST" | "PATCH" | "DELETE", body: object, key: string) {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch("/api/questions", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        // 409: the question has gone, so there is nothing left to type into or to warn about leaving.
        if (response.status === 409) setTyped(({ [key]: _gone, ...rest }) => rest);
        throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
      }
      setTyped(({ [key]: _saved, ...rest }) => rest);
      await load(weddingId!);
      return true;
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
      // The other side may have removed or changed what this was about.
      await load(weddingId!).catch((failed: unknown) => reportError(failed, "reading the planner's questions"));
      return false;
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
            {couple && one.options ? (
              <div role="group" aria-label={one.question} className="flex flex-col items-start gap-2">
                {one.options.map((o) => (
                  <Button key={o.label} disabled={busy} tone={one.answer === o.label ? "primary" : "quiet"} onClick={() => void send("PATCH", { id: one.id, answer: o.label }, one.id)}>
                    {o.label}
                    {priced(o.price, cash)}
                    {one.answer === o.label ? " · chosen" : ""}
                  </Button>
                ))}
              </div>
            ) : couple ? (
              <>
                <TextField label={`Your answer to: ${one.question}`} value={typed[one.id] ?? one.answer ?? ""} onChange={(text) => setTyped((was) => ({ ...was, [one.id]: text }))} />
                <Button disabled={busy || !typed[one.id]?.trim()} onClick={() => void send("PATCH", { id: one.id, answer: typed[one.id] }, one.id)}>
                  {one.answer ? "Change answer" : "Send answer"}
                </Button>
              </>
            ) : (
              <>
                {one.options ? <p className="text-xs text-slate">Offered: {one.options.map((o) => `${o.label}${priced(o.price, cash)}`).join(", ")}</p> : null}
                <p className="text-sm text-slate">{one.answer ?? "Waiting for their answer."}</p>
                <div className="flex flex-wrap items-end gap-2">
                  {one.options ? (
                    <Chosen one={one} crew={crew} />
                  ) : one.answer && moments.length > 0 ? (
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
      {couple ? null : !asking ? (
        <div className="mt-2">
          <Button
            onClick={() => {
              flushSync(() => setAsking(true));
              document.getElementById("new-question")?.focus();
            }}
          >
            New question
          </Button>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <TextField id="new-question" label="New question" placeholder="What is your first dance song?" value={typed["new"] ?? ""} onChange={(text) => setTyped((was) => ({ ...was, new: text }))} />
          <fieldset className="space-y-2">
            <legend className="text-xs text-slate">Choices for them to pick from, if you want: two or three, with prices</legend>
            {BLANK.map((i) => (
              <div key={i} className="flex gap-2">
                <TextField label={`Choice ${i + 1}`} value={typed[`label${i}`] ?? ""} onChange={(text) => setTyped((was) => ({ ...was, [`label${i}`]: text }))} />
                <TextField label={`Price ${i + 1} (${symbolOf(doc.event)})`} value={typed[`price${i}`] ?? ""} onChange={(text) => setTyped((was) => ({ ...was, [`price${i}`]: text }))} />
              </div>
            ))}
          </fieldset>
          <Button disabled={busy || !typed["new"]?.trim() || unfinished} onClick={() => void ask()}>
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

/** The couple's pick, with one tap to put it and its price in the budget. */
function Chosen({ one, crew }: { one: Question; crew: Record<string, unknown> }) {
  const chosen = one.options?.find((o) => o.label === one.answer);
  if (!chosen) return null;
  const held = supplierNamed(crew, chosen.label);
  // A supplier already there keeps the cost someone gave them: the Money page is where that changes.
  const same = held && (chosen.price === null || held["cost"] === chosen.price);
  return (
    <>
      {one.options!
        .filter((o) => o !== chosen && supplierNamed(crew, o.label))
        .map((o) => (
          <p key={o.label} role="status" className="w-full text-sm text-charcoal">
            {o.label} is also a supplier. If they no longer want it, remove it in{" "}
            <Link href="/delegation" className="underline">
              Delegation
            </Link>
            .
          </p>
        ))}
      {held ? (
        <p role="status" className="text-sm text-charcoal">{same ? "In the budget." : `${chosen.label} is already a supplier. Set their cost on the Money page.`}</p>
      ) : (
        <Button onClick={() => useKnotworkStore.getState().setSlice("crew", addToBudget(crew, newId("team"), chosen), { label: "a chosen supplier" })}>Add to the budget</Button>
      )}
    </>
  );
}
