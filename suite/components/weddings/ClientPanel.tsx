"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, Check, NumberField, Panel, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import type { Client } from "@/lib/planner/clients";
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
  title,
  onClose,
  onSave,
  onRemove,
  onStart,
}: {
  /** The record being read, or null when the panel is shut. */
  client: Client | null;
  title: string;
  onClose: () => void;
  onSave: (next: Client) => Promise<void>;
  onRemove?: (client: Client) => void;
  /** Turn an enquiry into a wedding. */
  onStart?: (next: Client) => void;
}) {
  return (
    <SlideOver open={client !== null} onClose={onClose} labelledBy="client-title">
      {client ? (
        <ClientForm key={client.id} client={client} title={title} onClose={onClose} onSave={onSave} onRemove={onRemove} onStart={onStart} />
      ) : null}
    </SlideOver>
  );
}

function ClientForm({
  client,
  title,
  onClose,
  onSave,
  onRemove,
  onStart,
}: Omit<Parameters<typeof ClientPanel>[0], "client"> & { client: Client }) {
  const [content, setContent] = useState(client.content);
  const [todo, setTodo] = useState("");
  const [due, setDue] = useState("");
  const set = <K extends keyof Client["content"]>(key: K, value: Client["content"][K]) => setContent((was) => ({ ...was, [key]: value }));
  useWarnBeforeLeaving(content !== client.content);
  const enquiry = client.weddingId === null;
  const next = { ...client, content };

  function addTodo() {
    if (!todo.trim()) return;
    set("todos", [...content.todos, { id: crypto.randomUUID(), text: todo.trim(), due, done: false }]);
    setTodo("");
    setDue("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void onSave(next);
  }

  return (
    <form onSubmit={submit} className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="client-title" className="font-display text-2xl text-charcoal">
          {title}
        </h2>
        <Button icon={X} title="Close" onClick={onClose}>
          <span className="sr-only">Close</span>
        </Button>
      </div>
      <p className="mt-1 text-sm">Only you see this. The couple and your assistants don’t.</p>

      {enquiry ? (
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
          <TextArea label="Your notes" value={content.notes} onChange={(v) => set("notes", v)} rows={5} />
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
      </Panel>

      <Panel title="Your to-do list">
        <ul className="space-y-1">
          {content.todos.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2">
              <Check
                label={item.due ? `${item.text} (by ${item.due})` : item.text}
                checked={item.done}
                onChange={(done) => set("todos", content.todos.map((t) => (t.id === item.id ? { ...t, done } : t)))}
              />
              <Button icon={X} tone="danger" title={`Remove ${item.text}`} onClick={() => set("todos", content.todos.filter((t) => t.id !== item.id))}>
                <span className="sr-only">Remove {item.text}</span>
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-2">
          <TextField label="New to-do" value={todo} onChange={setTodo} />
          <TextField label="By (optional)" type="date" value={due} onChange={setDue} />
          <Button disabled={!todo.trim()} onClick={addTodo}>
            Add to-do
          </Button>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-charcoal/10 pt-4">
        <span className="flex gap-2">
          {onRemove ? (
            <Button tone="danger" onClick={() => onRemove(client)}>
              Delete
            </Button>
          ) : null}
          {enquiry && onStart ? (
            <Button disabled={!content.name.trim()} onClick={() => onStart(next)}>
              Start their wedding
            </Button>
          ) : null}
        </span>
        <button
          type="submit"
          disabled={enquiry && !content.name.trim()}
          className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </form>
  );
}
