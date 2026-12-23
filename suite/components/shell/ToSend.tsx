"use client";

import { useEffect, useState } from "react";
import { Check, Send, Trash2, Undo2, X } from "lucide-react";
import { SlideOver } from "@/components/ui/SlideOver";
import { Reaches } from "@/components/charis/ActionCard";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readOutbox, readSent, recipient, ways, without, withSentAt, type Outgoing } from "@/lib/outbox/outbox";

/**
 * To send: messages waiting for one of the couple to send them. Charis and
 * Claude may put a message here; only a person pressing a button here sends it.
 */
const FROM = { you: "You", charis: "Charis", claude: "Claude" } as const;

export function ToSend() {
  const [open, setOpen] = useState(false);
  const count = useKnotworkStore((s) => readOutbox(s.doc).length);
  const sent = useKnotworkStore((s) => readSent(s.doc).length);
  // Nothing ever written for them: no tray to open.
  if (!count && !sent && !open) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count ? `To send: ${count} waiting` : "To send"}
        title="To send"
        className="relative inline-flex shrink-0 items-center rounded border border-charcoal/15 p-1.5 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center text-slate transition hover:border-gold hover:text-charcoal"
      >
        <Send size={15} aria-hidden />
        {count ? (
          <span aria-hidden className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-gold px-1 text-[0.65rem] leading-4 font-medium text-charcoal">
            {count}
          </span>
        ) : null}
      </button>
      <SlideOver open={open} onClose={() => setOpen(false)} labelledBy="to-send-title">
        <Tray onClose={() => setOpen(false)} />
      </SlideOver>
    </>
  );
}

function Tray({ onClose }: { onClose: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const messages = readOutbox(doc);
  const sent = readSent(doc);
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => {
    void fetch("/api/mail/account")
      .then((r) => (r.ok ? r.json() : { email: null }))
      .then((body: { email: string | null }) => setAccount(body.email));
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
        <h2 id="to-send-title" className="font-display text-2xl text-charcoal">
          To send
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1.5 text-slate hover:bg-stone hover:text-charcoal">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
        {messages.length ? (
          messages.map((m) => <Item key={m.id} message={m} account={account} />)
        ) : (
          <p className="text-sm">Nothing waiting. Messages Charis or Claude write for you land here, and go only when you send them.</p>
        )}
        {sent.length ? <Archive sent={sent} /> : null}
      </div>
    </div>
  );
}

function Archive({ sent }: { sent: Outgoing[] }) {
  const doc = useKnotworkStore((s) => s.doc);
  return (
    <details className="rounded-lg border border-charcoal/10 bg-white/40 p-3">
      <summary className="cursor-pointer text-sm font-medium text-charcoal">Sent ({sent.length})</summary>
      <ul className="mt-3 space-y-3">
        {sent.map((m) => {
          const name = recipient(doc, m.to)?.name ?? "Someone no longer in your wedding";
          return (
            <li key={m.id} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium text-charcoal">{name}</span>
                <span className="shrink-0 text-xs">{new Date(m.sentAt!).toLocaleDateString()}</span>
              </div>
              <p className="text-charcoal">{m.subject}</p>
              <p className="whitespace-pre-line">{m.body}</p>
              <button
                type="button"
                onClick={() => setSent(m.id, null, `moved the message to ${name} back to To send`)}
                className="mt-1 flex items-center gap-1 rounded-full border border-charcoal/10 px-3 py-1 text-xs text-charcoal hover:border-gold/60"
              >
                <Undo2 size={13} aria-hidden /> Not sent after all
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function setSent(id: string, sentAt: string | null, label: string) {
  const { raw, setSlices } = useKnotworkStore.getState();
  setSlices([["outbox", withSentAt(raw["outbox"], id, sentAt)]], { label });
}

function remove(id: string, label: string) {
  const { raw, setSlices } = useKnotworkStore.getState();
  setSlices([["outbox", without(raw["outbox"], id)]], { label });
}

function Item({ message, account }: { message: Outgoing; account: string | null }) {
  const doc = useKnotworkStore((s) => s.doc);
  // Only a wedding on your account can send by email: the send is claimed against it.
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const who = recipient(doc, message.to);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = who?.name ?? "Someone no longer in your wedding";

  const sendFromAccount = async () => {
    if (!who) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/mail/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wedding: weddingId, id: message.id, to: who.email, subject: message.subject, body: message.body }),
      });
      const reply = response.ok ? null : ((await response.json().catch(() => null)) as { error?: string; sent?: boolean } | null);
      // Sent, here or by the other of you a moment ago.
      if (response.ok || reply?.sent) return setSent(message.id, new Date().toISOString(), `sent to ${name}`);
      setError(reply?.error ?? "The email did not go. Try again.");
    } catch {
      setError("Could not tell whether it went. Press Send again: it will not go twice.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="rounded-lg border border-charcoal/10 bg-white/60 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-medium text-charcoal">{name}</h3>
        <span className="shrink-0 text-xs">from {FROM[message.from]}</span>
      </div>
      <p className="mt-1 text-sm text-charcoal">{message.subject}</p>
      <p className="mt-1 text-sm whitespace-pre-line">{message.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {who && account && who.email && weddingId ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void sendFromAccount()}
            className="flex items-center gap-1.5 rounded-full bg-charcoal px-3 py-1.5 text-sm text-parchment transition hover:bg-slate disabled:opacity-40"
          >
            <Send size={13} aria-hidden /> {busy ? "Sending..." : `Send from ${account}`}
          </button>
        ) : null}
        {who ? <Reaches reach={ways(who, message)} who={name} labelled /> : null}
        <button
          type="button"
          onClick={() => setSent(message.id, new Date().toISOString(), `sent to ${name}`)}
          className="flex items-center gap-1 rounded-full border border-charcoal/10 px-3 py-1 text-xs text-charcoal hover:border-gold/60"
        >
          <Check size={13} aria-hidden /> Sent it
        </button>
        <button
          type="button"
          onClick={() => remove(message.id, `threw away a message to ${name}`)}
          aria-label={`Throw away the message to ${name}`}
          className="rounded-full p-1.5 text-slate hover:text-danger"
        >
          <Trash2 size={14} aria-hidden />
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 rounded border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
          {error}
        </p>
      ) : null}
    </article>
  );
}
