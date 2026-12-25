"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, SelectField, TextArea } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { FileList, reply } from "@/components/weddings/FileList";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";
import type { ClientFile } from "@/lib/planner/files";
import { readBook, saveRecord, stars, type AddressBook, type KeptSupplier } from "@/lib/planner/suppliers";

/** A planner's own view of the suppliers in their book: rating, notes and files. */
export function SuppliersPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Escape or a click outside would drop what was typed; Discard changes says so first.
  const [locked, setLocked] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="suppliers-title" locked={locked}>
      {open ? <Suppliers onClose={onClose} onLock={setLocked} /> : null}
    </SlideOver>
  );
}

function Suppliers({ onClose, onLock }: { onClose: () => void; onLock: (locked: boolean) => void }) {
  const [book, setBook] = useState<AddressBook>();
  const [picked, setPicked] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const load = useCallback(async () => setBook(await readBook()), []);
  useEffect(() => {
    load().catch((cause: unknown) => setProblem(cause instanceof Error ? cause.message : String(cause)));
  }, [load]);
  useEffect(() => {
    onLock(dirty || busy);
    return () => onLock(false);
  }, [dirty, busy, onLock]);
  useWarnBeforeLeaving(dirty);

  const supplier = book?.suppliers.find((s) => s.id === picked);

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="suppliers-title" className="font-display text-2xl text-charcoal">
          Your suppliers
        </h2>
        <Button icon={X} disabled={busy} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      {book?.suppliers.length === 0 ? (
        <p className="text-sm">Your address book is empty. Save suppliers to it from the helpers page of a wedding you plan.</p>
      ) : null}
      {dirty ? <p className="text-sm">Save or discard your changes to pick another supplier.</p> : null}
      {book && book.suppliers.length > 0 ? (
        <fieldset disabled={dirty}>
          <SelectField
            label="Supplier"
            value={picked}
            onChange={setPicked}
            options={[{ value: "", label: "Pick one" }, ...book.suppliers.map((s) => ({ value: s.id, label: s.rating ? `${s.name} ${stars(s.rating)}` : s.name }))]}
          />
        </fieldset>
      ) : null}
      {supplier ? <Record key={supplier.id} account={book!.account} supplier={supplier} dirty={dirty} onDirty={setDirty} busy={busy} onBusy={setBusy} onSaved={load} /> : null}
      {!book && !problem ? <p className="text-sm text-slate">Loading…</p> : null}
      {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
    </div>
  );
}

interface RecordProps {
  account: string;
  supplier: KeptSupplier;
  dirty: boolean;
  onDirty: (dirty: boolean) => void;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onSaved: () => Promise<void>;
}

function Record({ account, supplier, dirty, onDirty, busy, onBusy: setBusy, onSaved }: RecordProps) {
  const [rating, setRating] = useState(supplier.rating);
  const [notes, setNotes] = useState(supplier.notes);
  const [problem, setProblem] = useState("");
  const [files, setFiles] = useState<ClientFile[] | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(`/api/planner/files?folder=${supplier.id}&account=${encodeURIComponent(account)}`);
    setFiles((await reply<{ files: ClientFile[] }>(response, "Their files could not be loaded.")).files);
  }, [supplier.id, account]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await saveRecord(account, supplier.name, { rating, notes });
      await onSaved();
      onDirty(false);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
    setBusy(false);
  }

  return (
    <>
      <p className="text-sm">{[supplier.tag, supplier.phone, supplier.email].filter(Boolean).join(" · ")}</p>
      <form onSubmit={(event) => void save(event)}>
        {/* Locked while saving: words typed then would look saved and not be. */}
        <fieldset disabled={busy} className="space-y-3">
          <SelectField
            label="Your rating"
            value={String(rating)}
            onChange={(value) => {
              setRating(Number(value));
              onDirty(true);
            }}
            options={[0, 1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n ? stars(n) : "Not rated" }))}
          />
          <TextArea
            label="Your notes"
            value={notes}
            rows={4}
            onChange={(value) => {
              setNotes(value);
              onDirty(true);
            }}
          />
          <button
            type="submit"
            disabled={!dirty}
            className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
          >
            Save
          </button>
          {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
        </fieldset>
      </form>
      <h3 className="font-medium text-charcoal">Price list, insurance and other files</h3>
      <FileList url="/api/planner/files" of={{ folder: supplier.id, account }} files={files} onReload={load} />
    </>
  );
}
