"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { PartnerCounts } from "@/components/partners/PartnerCounts";
import type { Counts } from "@/lib/partners/counts";
import { reportError } from "@/lib/sentry/report";
import { liveOrigin } from "@/lib/moved";
import { supplierCardSchema, type SupplierCard } from "@/lib/suppliers/card";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-2 text-sm text-charcoal focus:border-gold";
const EMPTY: SupplierCard = { name: "", work: "", phone: "", email: "", website: "", needs: "" };
const FIELDS = [
  ["name", "Business name", "text"],
  ["work", "What you do, such as Florist", "text"],
  ["phone", "Phone", "tel"],
  ["email", "Email", "email"],
  ["website", "Website", "url"],
] as const;

/** A request and its answer. One that never arrives reads as a failed one, so each caller says so. */
async function ask<Body>(init?: RequestInit, query = ""): Promise<{ status: number; body: (Body & { error?: string }) | null }> {
  try {
    const response = await fetch(`/api/suppliers/card${query}`, init);
    return { status: response.status, body: (await response.json().catch(() => null)) as (Body & { error?: string }) | null };
  } catch (cause) {
    reportError(cause, "saving a supplier card");
    return { status: 0, body: null };
  }
}

/** For a supplier: the card couples can add to their wedding. */
export function CardEditor() {
  const confirm = useConfirm();
  const [draft, setDraft] = useState<SupplierCard | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const { status, body } = await ask<{ card?: { token: string; content: unknown } | null; counts?: Counts }>();
      if (status === 401) return setSignedOut(true);
      if (status !== 200 || !body) return setNotice(body?.error ?? "Your card could not be loaded.");
      setCounts(body.counts ?? null);
      if (!body.card) return setDraft(EMPTY);
      setToken(body.card.token);
      const held = supplierCardSchema.safeParse(body.card.content);
      if (!held.success) setNotice("Your saved card cannot be read. Fill it in and publish it again.");
      setDraft(held.success ? held.data : EMPTY);
    })();
  }, []);

  if (signedOut) {
    return (
      <p className="text-slate">
        Your card is kept on your account.{" "}
        <Link href={`/login?next=${encodeURIComponent("/supplier/card")}`} className="underline">
          Sign in to make it
        </Link>
        .
      </p>
    );
  }
  if (!draft) return <p role="status" className="text-slate">{notice ?? "Opening…"}</p>;

  const publish = async () => {
    const valid = supplierCardSchema.safeParse(draft);
    if (!valid.success) return setNotice(valid.error.issues[0]!.message);
    setBusy(true);
    const { status, body } = await ask<{ token?: string }>({ method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(valid.data) });
    setBusy(false);
    if (status !== 200 || !body?.token) return setNotice(body?.error ?? "It could not be published.");
    setToken(body.token);
    setNotice("Published. Anyone with the link sees it as it is now.");
  };

  const takeDown = async () => {
    const ok = await confirm({ title: "Take your card down?", body: <p>The link and any badge pointing to it stop working for good. Couples who already added you keep their copy.</p>, action: "Take it down", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    const { status, body } = await ask({ method: "DELETE" }, `?token=${token}`);
    setBusy(false);
    if (status !== 200) return setNotice(body?.error ?? "It could not be taken down.");
    setToken(null);
    setNotice("Taken down.");
  };

  return (
    <div className="grid gap-3 text-sm text-charcoal">
      {FIELDS.map(([key, label, type]) => (
        <label key={key} className="grid gap-1">
          {label}
          <input type={type} className={CONTROL} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
        </label>
      ))}
      <label className="grid gap-1">
        What you need on the day
        <textarea rows={4} maxLength={1000} className={CONTROL} placeholder="Arrive 2 hours early, a table by a socket, a hot meal for 2" value={draft.needs} onChange={(event) => setDraft({ ...draft, needs: event.target.value })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button tone="primary" disabled={busy || !draft.name.trim()} onClick={() => void publish()}>
          {token ? "Update the card" : "Publish the card"}
        </Button>
        {token ? (
          <Button tone="danger" disabled={busy} onClick={() => void takeDown()}>
            Take it down
          </Button>
        ) : null}
      </div>
      {token ? (
        <label className="grid gap-1">
          Link for couples
          <input readOnly className={CONTROL} value={`${liveOrigin()}/supplier/card/${token}`} onFocus={(event) => event.target.select()} />
        </label>
      ) : null}
      {token && counts ? <PartnerCounts counts={counts} use="added to a wedding" /> : null}
      {notice ? <p role="status">{notice}</p> : null}
    </div>
  );
}
