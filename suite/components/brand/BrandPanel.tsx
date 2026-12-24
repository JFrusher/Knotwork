"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { logoFrom, readBrand, NEW_BRAND, type Brand } from "@/lib/brand/brand";
import { PlannedBy } from "./PlannedBy";

/** Where a planner sets the name, logo and colour their couples and suppliers see. */
export function BrandPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Closing while a save is out would take its failure with it.
  const [saving, setSaving] = useState(false);
  // Escape or a click outside would drop what was typed; Discard changes says so first.
  const [dirty, setDirty] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="brand-title" locked={saving || dirty}>
      {open ? <BrandForm onClose={onClose} busy={saving} setBusy={setSaving} onDirty={setDirty} /> : null}
    </SlideOver>
  );
}

function BrandForm({ onClose, busy, setBusy, onDirty }: { onClose: () => void; busy: boolean; setBusy: (busy: boolean) => void; onDirty: (dirty: boolean) => void }) {
  /** Undefined until read: saving before then would overwrite what is kept. */
  const [brand, setBrand] = useState<Brand>();
  const [kept, setKept] = useState<Brand>();
  const dirty = brand !== kept;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const [account, setAccount] = useState("");
  const [reading, setReading] = useState(false);
  /** The picture chosen last: one chosen before it may finish after, and counts for nothing. */
  const latest = useRef<Promise<string>>(null);
  const [problem, setProblem] = useState("");
  const say = (cause: unknown) => setProblem(cause instanceof Error ? cause.message : String(cause));

  useEffect(() => {
    readBrand()
      .then((read) => {
        setAccount(read.account);
        const found = read.brand ?? NEW_BRAND;
        setBrand(found);
        setKept(found);
      })
      .catch(say);
  }, []);

  async function send(method: "PUT" | "DELETE", body?: Brand) {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch("/api/planner/brand", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ account, brand: body }) });
      if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
      setBusy(false);
      onClose();
      return;
    } catch (cause) {
      say(cause);
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send("PUT", brand);
  }

  const set = <K extends keyof Brand>(key: K, value: Brand[K]) => setBrand((was) => was && { ...was, [key]: value });

  return (
    <form onSubmit={submit} className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="brand-title" className="font-display text-2xl text-charcoal">
          Your name and logo
        </h2>
        <Button icon={X} disabled={busy} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      <p className="mt-1 text-sm">Your couples see this, and so do their suppliers and helpers on their links.</p>

      {brand ? (
        <fieldset disabled={busy} className="mt-4 space-y-3">
          <TextField label="Business name" value={brand.name} onChange={(v) => set("name", v)} />
          <TextField label="Phone or email" value={brand.contact} onChange={(v) => set("contact", v)} />
          <TextField label="Website" value={brand.website} onChange={(v) => set("website", v)} />
          <label className="flex items-center gap-3 text-sm text-charcoal">
            Your colour
            <input type="color" value={brand.colour} onChange={(e) => set("colour", e.target.value)} className="h-11 w-16" />
          </label>
          <label className="block text-sm text-charcoal">
            Logo (optional)
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="mt-1 block text-sm"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setReading(true);
                const picture = logoFrom(file);
                latest.current = picture;
                void picture
                  .then(
                    (logo) => latest.current === picture && set("logo", logo),
                    (cause) => latest.current === picture && say(cause),
                  )
                  .finally(() => latest.current === picture && setReading(false));
              }}
            />
          </label>
          {brand.logo ? <Button onClick={() => set("logo", "")}>Remove logo</Button> : null}
          {brand.name.trim() ? <PlannedBy brand={brand} /> : null}
          <div className="flex flex-wrap justify-between gap-2 border-t border-charcoal/10 pt-4">
            <Button tone="danger" onClick={() => void send("DELETE")}>
              Show nothing
            </Button>
            <button
              type="submit"
              disabled={reading || !brand.name.trim()}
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
