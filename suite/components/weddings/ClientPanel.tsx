"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, Check, NumberField, Panel, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { ClientBills } from "./ClientBills";
import { ClientFiles } from "./ClientFiles";
import { Reach, WriteLinks } from "./Reach";
import type { Message } from "@/lib/planner/couples";
import { dated, type Job } from "@/lib/planner/recipe";
import { todayIso } from "@/lib/dates";
import { membersOf } from "@/lib/accounts/membersOf";
import { coupleTo } from "@/lib/planner/coupleMailto";
import { thankYou, weeklyUpdate } from "@/lib/planner/update";
import { money } from "@/lib/planner/bills";
import { type Client, todosFrom } from "@/lib/planner/clients";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

export const STAGES: Array<{ value: Client["content"]["stage"]; label: string }> = [
  { value: "enquiry", label: "Enquiry" },
  { value: "booked", label: "Booked" },
  { value: "lost", label: "Not going ahead" },
];

/**
 * What a planner keeps about one client and nobody else sees. With no wedding
 * yet, the names, date and stage live here too; once there is one, the wedding
 * holds them.
 */
export function ClientPanel({
  client,
  ...form
}: {
  /** The record being read, or null when the panel is shut. */
  client: Client | null;
  title: string;
  /** The signed-in account, or null if the page does not know it. */
  account: string | null;
  /** Their wedding is on the planner's list, so it holds the names, date and stage. */
  listed: boolean;
  /** The planner's saved wording. */
  messages: Message[];
  onClose: () => void;
  /** Rejects with what went wrong; the panel stays open and says it. */
  onSave: (next: Client) => Promise<void>;
  /** Rejects as `onSave` does. */
  onRemove?: (client: Client) => Promise<void>;
  /** Turn an enquiry into a wedding. Rejects as `onSave` does. */
  onStart?: (next: Client) => Promise<void>;
}) {
  const [locked, setLocked] = useState(false);
  // The panel stays mounted when shut, so closing it hands focus back to what opened it.
  return (
    <SlideOver open={client !== null} onClose={form.onClose} labelledBy="client-title" locked={locked}>
      {client ? <ClientForm key={client.id} client={client} onDirty={setLocked} {...form} /> : null}
    </SlideOver>
  );
}

function ClientForm({
  client,
  title,
  account,
  listed,
  messages,
  onClose,
  onSave,
  onRemove,
  onStart,
  onDirty,
}: Omit<Parameters<typeof ClientPanel>[0], "client"> & { client: Client; onDirty: (dirty: boolean) => void }) {
  const [content, setContent] = useState(client.content);
  const [todo, setTodo] = useState("");
  const [due, setDue] = useState("");
  const [theirs, setTheirs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState("");
  const [usual, setUsual] = useState("");
  // The couple's addresses on their wedding, for an email when this record has none.
  const [joined, setJoined] = useState("");
  const wedding = listed ? client.weddingId : null;
  useEffect(() => {
    if (!wedding) return;
    void membersOf(wedding).then(
      (people) => setJoined(coupleTo(people)),
      (cause: Error) => setProblem(cause.message),
    );
  }, [wedding]);
  const wording = messages.find((m) => m.id === picked);
  const set = <K extends keyof Client["content"]>(key: K, value: Client["content"][K]) => setContent((was) => ({ ...was, [key]: value }));
  const dirty = content !== client.content || todo.trim() !== "";
  useWarnBeforeLeaving(dirty);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const enquiry = client.weddingId === null;
  /** A to-do still in the box counts: Enter and Save must not lose it. */
  const pending = todosFrom(todo, due, theirs);
  const next = () => ({ ...client, content: { ...content, todos: [...content.todos, ...pending] } });

  async function run(work: (record: Client) => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work(next());
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
    setBusy(false);
  }

  async function addUsual() {
    setUsual("");
    // Locked until they arrive: the list is rebuilt from what it held on this tap.
    setBusy(true);
    const response = await fetch("/api/planner/recipe").catch(() => null);
    const body = (await response?.json().catch(() => null)) as { account?: string; jobs?: Job[]; error?: string } | null;
    setBusy(false);
    if (!response?.ok || !body?.jobs) return setUsual(body?.error ?? "Your usual jobs could not be loaded.");
    if (body.account !== account) return setUsual("You have signed in to another account. Reload the page.");
    if (body.jobs.length === 0) return setUsual("You have no usual jobs yet. Write them under Your usual jobs.");
    const added = dated(body.jobs, content.date, content.todos);
    if (content.todos.length + added.length > 100) return setUsual("That would pass 100 to-dos. Remove some first.");
    set("todos", [...content.todos, ...added]);
    setUsual(added.length === 0 ? "They have all of them already." : `Added ${added.length}. Save to keep them.`);
  }

  function addTodo() {
    set("todos", next().content.todos);
    setTodo("");
    setDue("");
    setTheirs(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(onSave);
  }

  return (
    <form onSubmit={submit} className="p-6">
      {/* Nothing changes while a write is on its way: what closes is what was sent. */}
      <fieldset disabled={busy}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="client-title" className="font-display text-2xl text-charcoal">
          {title}
        </h2>
        <Button icon={X} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      <p className="mt-1 text-sm">Only you see this. The couple and your assistants don’t.</p>

      {!listed ? (
        <Panel title="Who">
          <div className="space-y-3">
            <TextField label="Names" value={content.name} onChange={(v) => set("name", v)} placeholder="Sam and Alex" />
            <SelectField label="Stage" value={content.stage} onChange={(v) => set("stage", v)} options={STAGES} />
            <TextField label="Date they have in mind" type="date" value={content.date} onChange={(v) => set("date", v)} />
          </div>
        </Panel>
      ) : null}

      <Panel title="Notes">
        <div className="space-y-3">
          <TextField label="How to reach them" value={content.contact} onChange={(v) => set("contact", v)} />
          <Reach contact={content.contact} name={content.name || "this couple"} />
          <a href={weeklyUpdate(content, todayIso(), joined)} className="inline-block rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold">
            Email this week’s update
          </a>
          {content.date && content.date < todayIso() ? (
            <a href={thankYou(content, joined)} className="ml-2 inline-block rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold">
              Email a thank-you
            </a>
          ) : null}
          <Check label="Tidied away: off my lists" checked={content.archived} onChange={(archived) => set("archived", archived)} />
          {messages.length > 0 ? (
            <>
              <SelectField label="Write with a saved message" value={picked} onChange={setPicked} options={[{ value: "", label: "Pick one" }, ...messages.map((m) => ({ value: m.id, label: m.title }))]} />
              {wording ? <WriteLinks contact={content.contact} joined={joined} message={wording} /> : null}
            </>
          ) : null}
          <TextArea label="Your notes" value={content.notes} onChange={(v) => set("notes", v)} rows={5} />
        </div>
      </Panel>

      <Panel title="Travel to the venue, one way">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Miles" min={0} step={0.1} value={content.miles} onChange={(v) => set("miles", v)} />
          <NumberField label="Minutes" min={0} value={content.travelMinutes} onChange={(v) => set("travelMinutes", v)} />
        </div>
      </Panel>

      <Panel title="Your fee">
        {(["deposit", "balance"] as const).map((key) => {
          const name = key === "deposit" ? "Deposit" : "Balance";
          const payment = content[key];
          return (
            <div key={key} className="mb-3 grid grid-cols-2 gap-3">
              <NumberField label={`${name} (£)`} min={0} step={0.01} value={payment.amount} onChange={(amount) => set(key, { ...payment, amount })} />
              <TextField label={`${name} due`} type="date" value={payment.due} onChange={(v) => set(key, { ...payment, due: v })} />
              <Check label={`${name} paid`} checked={payment.paid} onChange={(paid) => set(key, { ...payment, paid })} />
            </div>
          );
        })}
        <NumberField label="Commission from suppliers (£)" min={0} step={0.01} value={content.commission} onChange={(v) => set("commission", v)} />
        <NumberField label="Hours spent" min={0} step={0.25} value={content.hours} onChange={(v) => set("hours", v)} />
        {content.hours > 0 ? (
          <p className="text-sm text-slate">{money((content.deposit.amount + content.balance.amount + content.commission) / content.hours)} an hour, fee and commission together.</p>
        ) : null}
      </Panel>

      <Panel title="Your to-do list">
        <ul className="space-y-1">
          {content.todos.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2">
              <Check
                label={`${item.theirs ? "Them: " : ""}${item.text}${item.due ? ` (by ${item.due})` : ""}`}
                checked={item.done}
                onChange={(done) => set("todos", content.todos.map((t) => (t.id === item.id ? { ...t, done, doneOn: done ? todayIso() : "" } : t)))}
              />
              <Button icon={X} tone="danger" title={`Remove ${item.text}`} onClick={() => set("todos", content.todos.filter((t) => t.id !== item.id))}>
                <span className="sr-only">Remove {item.text}</span>
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-2">
          <TextArea label="New to-do. Paste meeting notes to add one a line." value={todo} onChange={setTodo} rows={2} />
          <TextField label="By (optional)" type="date" value={due} onChange={setDue} />
          <Check label="For the couple to do" checked={theirs} onChange={setTheirs} />
          <Button disabled={!todo.trim()} onClick={addTodo}>
            Add to-do
          </Button>
          {account ? (
            <>
              <Button disabled={!content.date} onClick={() => void addUsual()}>
                Add your usual jobs
              </Button>
              {content.date ? null : <p className="text-sm text-slate">{listed ? "Set the date on their wedding first, so each job gets a date." : "Set their wedding date first, so each job gets a date."}</p>}
              {usual ? (
                <p role="status" className="text-sm text-slate">
                  {usual}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </Panel>

      {/* A record must be saved before files can sit under it. */}
      {account && client.version > 0 ? (
        <>
          <ClientBills clientId={client.id} account={account} name={client.content.name} unsaved={dirty} />
          <ClientFiles clientId={client.id} account={account} wedding={client.weddingId} />
        </>
      ) : (
        <p className="mb-3 text-sm">Save this record to add quotes, invoices and files.</p>
      )}

      {problem ? <p role="alert" className="mb-3 text-sm text-danger">{problem}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-charcoal/10 pt-4">
        <span className="flex gap-2">
          {onRemove ? (
            <Button tone="danger" disabled={busy} onClick={() => void run(() => onRemove(client))}>
              Delete
            </Button>
          ) : null}
          {enquiry && onStart ? (
            <Button disabled={busy || !content.name.trim()} onClick={() => void run(onStart)}>
              Start their wedding
            </Button>
          ) : null}
        </span>
        <button
          type="submit"
          disabled={busy || (!listed && !content.name.trim())}
          className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Save
        </button>
      </div>
      </fieldset>
    </form>
  );
}
