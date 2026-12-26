"use client";

import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { normaliseDietary } from "@/lib/model/dietary";
import type { NewPlace } from "@/lib/guests/edit";
import type { Place } from "@/lib/guests/places";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";
import { draftPlace, newKind, placeReady, NewPlaceFields, PlaceOptions, type PlaceAxis } from "./PlaceFields";

const REPLIES: Array<{ value: RsvpStatus; label: string }> = [
  { value: "confirmed", label: "Yes" },
  { value: "pending", label: "Not yet" },
  { value: "declined", label: "No" },
];

/**
 * Add guests one after another. "Add and next" keeps the box open and clears
 * what is theirs alone; the reply, side, table, tags and group or family stay as
 * they were, since a run of guests usually shares them. A family made here is
 * made with its first guest, and the next ones join it.
 */
export function AddGuestDialog({
  open,
  onClose,
  sides,
  tables,
  places,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  sides: Array<{ value: Side; label: string }>;
  tables: Array<{ id: string; label: string; free: number }>;
  places: Place[];
  /** `places` are a group and a household: an id, "" for none, or one to make first. Says the ids they went in. */
  onAdd: (who: Partial<Guest>, tableId: string | null, places: ReadonlyArray<string | NewPlace>) => string[];
}) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="add-guest-title" width="max-w-lg">
      <Form onClose={onClose} sides={sides} tables={tables} places={places} onAdd={onAdd} />
    </Dialog>
  );
}

function Form({ onClose, sides, tables, places, onAdd }: Omit<Parameters<typeof AddGuestDialog>[0], "open">) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [food, setFood] = useState("");
  const [knownAs, setKnownAs] = useState("");
  const [entree, setEntree] = useState("");
  const [notes, setNotes] = useState("");
  const [child, setChild] = useState(false);
  const [tags, setTags] = useState("");
  const [reply, setReply] = useState<RsvpStatus>("pending");
  const [side, setSide] = useState<Side>("");
  const [tableId, setTableId] = useState("");
  const [chosen, setChosen] = useState<Record<PlaceAxis, string | NewPlace>>({ group: "", household: "" });
  const [problem, setProblem] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const tagList = [...new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean))];
  const ready = (firstName.trim() !== "" || lastName.trim() !== "") && Object.values(chosen).every((each) => typeof each === "string" || placeReady(each));

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    // The table stays chosen from one guest to the next, so it can fill up.
    const full = reply === "declined" ? undefined : tables.find((table) => table.id === tableId && table.free <= 0);
    if (full) {
      setProblem(`Not added. ${full.label} is full. Choose another table.`);
      return;
    }
    let joined: string[];
    try {
      joined = onAdd(
        { firstName, lastName, knownAs, email, rsvpStatus: reply, side, dietary: normaliseDietary(food), dietaryRaw: food.trim(), entree: entree.trim(), notes, tags: tagList, ...(child ? { child } : {}) },
        tableId || null,
        [chosen.group, chosen.household],
      );
    } catch (cause) {
      // Their group or family went while the box was open: nobody was added.
      setProblem(`Not added. ${cause instanceof Error ? cause.message : String(cause)} Choose another.`);
      setChosen({ group: "", household: "" });
      return;
    }
    setProblem("");
    setChosen({ group: joined[0]!, household: joined[1]! });
    setAdded([...added, `${firstName} ${lastName}`.trim()]);
    setFirstName("");
    setLastName("");
    setEmail("");
    setFood("");
    setKnownAs("");
    setEntree("");
    setNotes("");
    setChild(false);
    event.currentTarget.querySelector("input")?.focus();
  }

  useWarnBeforeLeaving(`${firstName}${lastName}`.trim() !== "");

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
          options={[{ value: "", label: "No table yet" }, ...tables.map((t) => ({ value: t.id, label: `${t.label} — ${t.free > 0 ? `${t.free} free` : "full"}`, disabled: t.free <= 0 }))]}
        />
        <label className="col-span-2 flex items-center gap-2 text-sm text-charcoal">
          <input type="checkbox" checked={child} onChange={(event) => setChild(event.target.checked)} />
          Child
        </label>
        {(["group", "household"] as const).map((of) => {
          const place = chosen[of];
          const making = typeof place !== "string";
          const put = (next: string | NewPlace) => setChosen((was) => ({ ...was, [of]: next }));
          return (
            <div key={of} className="col-span-2 space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs text-slate">{of === "group" ? "Group" : "Household (who shares their invitation)"}</span>
                <select
                  value={making ? `new:${place.kind}` : place}
                  onChange={(event) => {
                    const kind = newKind(event.target.value);
                    put(kind ? draftPlace(kind, making ? place.inside : place, places, kind === "family" ? lastName.trim() : "") : event.target.value);
                  }}
                  className="w-full rounded border border-charcoal/15 bg-parchment px-2 py-1.5 text-sm text-charcoal focus:border-gold"
                >
                  <option value="">None yet</option>
                  <PlaceOptions places={places} of={of} />
                </select>
              </label>
              {making ? <NewPlaceFields draft={place} onChange={put} places={places} /> : null}
            </div>
          );
        })}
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
      {problem ? <p role="alert" className="mt-4 text-sm text-danger">{problem}</p> : null}
      <p role="status" className="mt-4 min-h-5 text-sm text-slate">
        {added.length === 0 ? "" : `Added ${added[added.length - 1]}. ${added.length} so far.`}
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <Button onClick={onClose}>{added.length === 0 ? "Cancel" : "Done"}</Button>
        <button
          type="submit"
          disabled={!ready}
          className="inline-flex items-center gap-1.5 rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Add and next
        </button>
      </div>
    </form>
  );
}
