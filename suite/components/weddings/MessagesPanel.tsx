"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";
import type { Message } from "@/lib/planner/couples";

/** Wording a planner writes once and starts emails and texts with. */
export function MessagesPanel({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (messages: Message[]) => void }) {
  // Escape or a click outside would drop what was typed; Discard changes says so first.
  const [locked, setLocked] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="messages-title" locked={locked}>
      {open ? <MessagesForm onClose={onClose} onSaved={onSaved} onLock={setLocked} /> : null}
    </SlideOver>
  );
}

function MessagesForm({ onClose, onSaved, onLock }: { onClose: () => void; onSaved: (messages: Message[]) => void; onLock: (locked: boolean) => void }) {
  /** Undefined until read: saving before then would overwrite what is kept. */
  const [messages, setMessages] = useState<Message[]>();
  const [kept, setKept] = useState<Message[]>();
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dirty = messages !== kept;
  useEffect(() => {
    onLock(dirty || busy);
    return () => onLock(false);
  }, [dirty, busy, onLock]);
  useWarnBeforeLeaving(dirty);

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/planner/messages");
      const body = (await response.json().catch(() => null)) as { messages?: Message[]; account?: string; error?: string } | null;
      if (!response.ok || !body?.messages) return setProblem(body?.error ?? "Your messages could not be loaded.");
      setAccount(body.account!);
      setMessages(body.messages);
      setKept(body.messages);
    })().catch(() => setProblem("Your messages could not be loaded."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/messages", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account, messages }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      onSaved(messages!);
      return onClose();
    }
    setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
  }

  const change = (id: string, part: Partial<Message>) => setMessages(messages!.map((m) => (m.id === id ? { ...m, ...part } : m)));

  return (
    <form onSubmit={(event) => void save(event)} className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="messages-title" className="font-display text-2xl text-charcoal">
          Your messages
        </h2>
        <Button icon={X} disabled={busy} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      <p className="mt-1 text-sm">Pick one on a client’s record to start an email or a text to them.</p>
      {messages ? (
        <fieldset disabled={busy} className="mt-4 space-y-4">
          {messages.map((message, at) => (
            <div key={message.id} className="space-y-2 border-b border-charcoal/10 pb-4">
              <TextField label={`Message ${at + 1} name`} value={message.title} onChange={(title) => change(message.id, { title })} />
              <TextArea label={`Message ${at + 1} words`} value={message.text} onChange={(text) => change(message.id, { text })} rows={4} />
              <Button tone="danger" onClick={() => setMessages(messages.filter((m) => m.id !== message.id))}>
                Remove message {at + 1}
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-2">
            <Button disabled={messages.length >= 30} onClick={() => setMessages([...messages, { id: crypto.randomUUID(), title: "", text: "" }])}>
              Add a message
            </Button>
            <button
              type="submit"
              disabled={!dirty || messages.some((m) => !m.title.trim())}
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
