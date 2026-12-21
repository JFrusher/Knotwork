"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { normaliseDietary } from "@/lib/model/dietary";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";

const REPLIES: Array<{ value: RsvpStatus; label: string }> = [
  { value: "confirmed", label: "Yes" },
  { value: "pending", label: "Not yet" },
  { value: "declined", label: "No" },
];

/**
 * Add guests one after another. "Add and next" keeps the box open and clears
 * what is theirs alone; the reply, side, table and tags stay as they were,
 * since a run of guests usually shares them.
 */
export function AddGuestDialog({
  open,
  onClose,
  sides,
  tables,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  sides: Array<{ value: Side; label: string }>;
  tables: Array<{ id: string; label: string; free: number }>;
  onAdd: (who: Partial<Guest>, tableId: string | null) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="add-guest-title" width="max-w-lg">
      <Form onClose={onClose} sides={sides} tables={tables} onAdd={onAdd} />
    </Dialog>
  );
}

function Form({ onClose, sides, tables, onAdd }: Omit<Parameters<typeof AddGuestDialog>[0], "open">) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [food, setFood] = useState("");
  const [knownAs, setKnownAs] = useState("");
  const [entree, setEntree] = useState("");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [reply, setReply] = useState<RsvpStatus>("pending");
  const [side, setSide] = useState<Side>("");
  const [tableId, setTableId] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const tagList = [...new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean))];
  const named = firstName.trim() !== "" || lastName.trim() !== "";

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!named) return;
    onAdd(
      { firstName, lastName, knownAs, email, rsvpStatus: reply, side, dietary: normaliseDietary(food), dietaryRaw: food.trim(), entree: entree.trim(), notes, tags: tagList },
      tableId || null,
    );
    setAdded([...added, `${firstName} ${lastName}`.trim()]);
    setFirstName("");
    setLastName("");
    setEmail("");
    setFood("");
    setKnownAs("");
    setEntree("");
    setNotes("");
    event.currentTarget.querySelector("input")?.focus();
  }

  return (
    <form onSubmit={submit} className="p-6">
      <h2 id="add-guest-title" className="font-display text-2xl text-charcoal">
        Add a guest
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <TextField label="First name" value={firstName} onChange={setFirstName} />
        <TextField label="Last name" value={lastName} onChange={setLastName} />
        <div className="col-span-2">
          <TextField label="Email" type="email" value={email} onChange={setEmail} />
        </div>
        <SelectField label="Reply" value={reply} onChange={setReply} options={REPLIES} />
        <SelectField label="Side" value={side} onChange={setSide} options={sides.map((s) => ({ value: s.value, label: s.label }))} />
        <TextField label="Food" value={food} onChange={setFood} placeholder="Vegetarian, coeliac..." />
        <SelectField
          label="Table"
          value={tableId}
          onChange={setTableId}
          options={[{ value: "", label: "No table yet" }, ...tables.map((t) => ({ value: t.id, label: `${t.label} — ${t.free} free` }))]}
        />
      </div>
      <details className="mt-4">
        {/* The tags carry on to the next guest, so they show even when this is closed. */}
        <summary className="cursor-pointer text-sm text-slate hover:text-charcoal">More{tagList.length > 0 ? ` · tagged ${tagList.join(", ")}` : ""}</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <TextField label="Known as" value={knownAs} onChange={setKnownAs} placeholder="Granny Jo" />
          <TextField label="Main course" value={entree} onChange={setEntree} />
          <div className="col-span-2">
            <TextField label="Tags, separated by commas" value={tags} onChange={setTags} />
          </div>
          <div className="col-span-2">
            <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} />
          </div>
        </div>
      </details>
      <p role="status" className="mt-4 min-h-5 text-sm text-slate">
        {added.length === 0 ? "" : `Added ${added[added.length - 1]}. ${added.length} so far.`}
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <Button onClick={onClose}>{added.length === 0 ? "Cancel" : "Done"}</Button>
        <button
          type="submit"
          disabled={!named}
          className="inline-flex items-center gap-1.5 rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Add and next
        </button>
      </div>
    </form>
  );
}
