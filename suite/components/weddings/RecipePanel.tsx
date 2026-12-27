"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, NumberField, SelectField, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import type { Job } from "@/lib/planner/recipe";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

/** The jobs a planner writes once, to add to each couple with dates. Seen only by them. */
export function RecipePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Escape or a click outside would drop what was typed; Discard changes says so first.
  const [locked, setLocked] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="recipe-title" locked={locked}>
      {open ? <RecipeForm onClose={onClose} onLock={setLocked} /> : null}
    </SlideOver>
  );
}

function RecipeForm({ onClose, onLock }: { onClose: () => void; onLock: (locked: boolean) => void }) {
  /** Undefined until read: saving before then would overwrite what is kept. */
  const [jobs, setJobs] = useState<Job[]>();
  const [kept, setKept] = useState<Job[]>();
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dirty = jobs !== kept;
  useEffect(() => {
    onLock(dirty || busy);
    return () => onLock(false);
  }, [dirty, busy, onLock]);
  useWarnBeforeLeaving(dirty);

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/planner/recipe");
      const body = (await response.json().catch(() => null)) as { jobs?: Job[]; account?: string; error?: string } | null;
      if (!response.ok || !body?.jobs) return setProblem(body?.error ?? "Your usual jobs could not be loaded.");
      setAccount(body.account!);
      setJobs(body.jobs);
      setKept(body.jobs);
    })().catch(() => setProblem("Your usual jobs could not be loaded."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/recipe", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account, jobs }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) return onClose();
    setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
  }

  const change = (id: string, part: Partial<Job>) => setJobs(jobs!.map((job) => (job.id === id ? { ...job, ...part } : job)));

  return (
    <form onSubmit={(event) => void save(event)} className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="recipe-title" className="font-display text-2xl text-charcoal">
          Your usual jobs
        </h2>
        <Button icon={X} disabled={busy} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      <p className="mt-1 text-sm">Add them to a couple’s to-do list from their client record, each dated from their wedding day. Only you see them.</p>
      {jobs ? (
        <fieldset disabled={busy} className="mt-4 space-y-4">
          {jobs.map((job, at) => (
            <div key={job.id} className="space-y-2 border-b border-charcoal/10 pb-4">
              <TextField label={`Job ${at + 1}`} value={job.text} onChange={(text) => change(job.id, { text })} />
              <div className="grid grid-cols-2 gap-2">
                <NumberField label={`Job ${at + 1} weeks`} min={1} max={104} step={1} value={Math.abs(job.weeks)} onChange={(n) => {
                  // Before or after is the sign, which 0 would lose.
                  if (n >= 1) change(job.id, { weeks: (job.weeks < 0 ? -1 : 1) * Math.round(n) });
                }} />
                <SelectField
                  label={`Job ${at + 1} before or after`}
                  value={job.weeks < 0 ? "after" : "before"}
                  onChange={(side) => change(job.id, { weeks: (side === "after" ? -1 : 1) * Math.abs(job.weeks) })}
                  options={[{ value: "before", label: "Before the day" }, { value: "after", label: "After the day" }]}
                />
              </div>
              <Button tone="danger" onClick={() => setJobs(jobs.filter((other) => other.id !== job.id))}>
                Remove job {at + 1}
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-2">
            <Button disabled={jobs.length >= 50} onClick={() => setJobs([...jobs, { id: crypto.randomUUID(), text: "", weeks: 4 }])}>
              Add a job
            </Button>
            <button
              type="submit"
              disabled={!dirty || jobs.some((job) => !job.text.trim())}
              className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </fieldset>
      ) : problem ? null : (
        <p className="mt-4 text-sm text-slate">Loading…</p>
      )}
      {problem ? <p role="alert" className="mt-3 text-sm text-danger">{problem}</p> : null}
    </form>
  );
}
