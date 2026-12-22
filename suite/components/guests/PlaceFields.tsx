"use client";

import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Trash2 } from "lucide-react";
import { Button, SelectField, TextField } from "@/components/ui/controls";
import type { NewPlace } from "@/lib/guests/edit";
import { PLACE_KINDS, sitsIn, type Place, type PlaceKind } from "@/lib/guests/places";

const NEW = "new:";

/** The kind a "New family…" choice stands for, or null for a place already there. */
export const newKind = (value: string): PlaceKind | null => (value.startsWith(NEW) ? (value.slice(NEW.length) as PlaceKind) : null);

/** The options of a select that puts guests in a group, subgroup or family, or offers to make one. */
export function PlaceOptions({ places, makes = true }: { places: readonly Place[]; makes?: boolean }) {
  return (
    <>
      {PLACE_KINDS.map(({ kind, many }) => {
        const these = places.filter((place) => place.kind === kind);
        return these.length === 0 ? null : (
          <optgroup key={kind} label={many}>
            {these.map((place) => (
              <option key={place.id} value={place.id}>
                {place.path}
              </option>
            ))}
          </optgroup>
        );
      })}
      {makes ? (
        <optgroup label="Make one">
          {PLACE_KINDS.filter(({ kind }) => kind !== "subgroup" || places.some((place) => place.kind === "group")).map(({ kind, one }) => (
            <option key={kind} value={`${NEW}${kind}`}>
              New {one}…
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

/** A new place's name, and what it sits in. */
export function NewPlaceFields({ draft, onChange, places }: { draft: NewPlace; onChange: (next: NewPlace) => void; places: readonly Place[] }) {
  const { one } = PLACE_KINDS.find(({ kind }) => kind === draft.kind)!;
  const holders = places.filter((place) => sitsIn(draft.kind, place.kind));
  return (
    <>
      <TextField label={`Name of the new ${one}`} value={draft.name} onChange={(name) => onChange({ ...draft, name })} placeholder={draft.kind === "family" ? "Smith" : draft.kind === "group" ? "Uni friends" : "Flatmates"} />
      {draft.kind !== "group" && holders.length > 0 ? (
        <SelectField
          label={`Group the ${one} sits in`}
          value={draft.inside}
          onChange={(inside) => onChange({ ...draft, inside })}
          options={[...(draft.kind === "family" ? [{ value: "", label: "None, on its own" }] : draft.inside === "" ? [{ value: "", label: "Choose a group" }] : []), ...holders.map((place) => ({ value: place.id, label: place.path }))]}
        />
      ) : null}
    </>
  );
}

/** Whether it can be made: it has a name, and a subgroup has its group. */
export const placeReady = ({ kind, name, inside }: NewPlace) => name.trim() !== "" && (kind !== "subgroup" || inside !== "");

/**
 * What a new place starts as. It sits in `at`, where its guests are now, as far
 * as it can: a family in their group or subgroup, a subgroup in their group.
 */
export function draftPlace(kind: PlaceKind, at: string, places: readonly Place[], name = ""): NewPlace {
  const now = places.find((place) => place.id === at);
  const group = (now?.kind === "group" ? now.id : now?.groupId) ?? "";
  const subgroup = (now?.kind === "subgroup" ? now.id : now?.subgroupId) ?? "";
  return { kind, name, inside: kind === "family" ? subgroup || group : kind === "subgroup" ? group : "" };
}

/** Make a group, subgroup or family for guests already on the list. */
export function NewPlaceDialog({ start, who, places, onClose, onMake }: { start: NewPlace | null; /** Who goes in it, or "" for nobody yet. */ who: string; places: readonly Place[]; onClose: () => void; onMake: (place: NewPlace) => void }) {
  return (
    <Dialog open={start !== null} onClose={onClose} labelledBy="new-place-title" width="max-w-md">
      {start ? <Form start={start} who={who} places={places} onClose={onClose} onMake={onMake} /> : null}
    </Dialog>
  );
}

function Form({ start, who, places, onClose, onMake }: Omit<Parameters<typeof NewPlaceDialog>[0], "start"> & { start: NewPlace }) {
  const [draft, setDraft] = useState(start);
  const [problem, setProblem] = useState("");
  return (
    <form
      className="space-y-3 p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!placeReady(draft)) return;
        try {
          onMake(draft);
        } catch (cause) {
          setProblem(cause instanceof Error ? cause.message : String(cause));
        }
      }}
    >
      <h2 id="new-place-title" className="font-display text-2xl text-charcoal">
        New {draft.kind}
      </h2>
      <p className="text-sm text-slate">{who ? `For ${who}.` : "Empty to start with. Put guests in it after."}</p>
      <NewPlaceFields draft={draft} onChange={setDraft} places={places} />
      {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onClose}>Cancel</Button>
        <SubmitButton disabled={!placeReady(draft)}>Make it</SubmitButton>
      </div>
    </form>
  );
}

function SubmitButton({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export interface PlaceEdits {
  onSave: (id: string, to: { name: string; colour: string; inside: string }) => void;
  onJoin: (place: Place, into: Place) => void;
  onRemove: (place: Place) => void;
}

/** Everything about a group, subgroup or family already there: its name, its colour, what it sits in, joining it to another, and taking it away. */
export function EditPlaceDialog({ place, places, onClose, ...edits }: { place: Place | null; places: readonly Place[]; onClose: () => void } & PlaceEdits) {
  return (
    <Dialog open={place !== null} onClose={onClose} labelledBy="edit-place-title" width="max-w-md">
      {place ? <EditForm place={place} places={places} onClose={onClose} {...edits} /> : null}
    </Dialog>
  );
}

function EditForm({ place, places, onClose, onSave, onJoin, onRemove }: { place: Place; places: readonly Place[]; onClose: () => void } & PlaceEdits) {
  // What it sits in can have gone; the nearest one that has not is where it stands.
  const [draft, setDraft] = useState({ name: place.name, colour: place.colour ?? "", inside: [place.subgroupId, place.groupId].find((id) => id && places.some((p) => p.id === id)) ?? "" });
  const [into, setInto] = useState("");
  const [problem, setProblem] = useState("");
  const holders = places.filter((other) => sitsIn(place.kind, other.kind));
  const others = places.filter((other) => other.kind === place.kind && other.id !== place.id);
  const attempt = (act: () => void) => {
    try {
      act();
      onClose();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
  };
  return (
    <form
      className="space-y-3 p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.name.trim()) attempt(() => onSave(place.id, draft));
      }}
    >
      <h2 id="edit-place-title" className="font-display text-2xl text-charcoal">
        Edit {place.name}
      </h2>
      <TextField label="Name" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
      <label className="flex items-center gap-3 text-xs text-slate">
        Colour
        <input type="color" value={draft.colour} onChange={(event) => setDraft({ ...draft, colour: event.target.value })} className="h-8 w-14 cursor-pointer rounded border border-charcoal/15 bg-parchment" />
      </label>
      {place.kind !== "group" && holders.length > 0 ? (
        <SelectField
          label="Sits in"
          value={draft.inside}
          onChange={(inside) => setDraft({ ...draft, inside })}
          options={[...(place.kind === "family" ? [{ value: "", label: "None, on its own" }] : []), ...holders.map((other) => ({ value: other.id, label: other.path }))]}
        />
      ) : null}
      {others.length > 0 ? (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <SelectField
              label={`Or join it to another ${place.kind}, which keeps its name`}
              value={into}
              onChange={setInto}
              options={[{ value: "", label: `Choose a ${place.kind}` }, ...others.map((other) => ({ value: other.id, label: other.path }))]}
            />
          </div>
          <Button disabled={!into} onClick={() => attempt(() => onJoin(place, others.find((other) => other.id === into)!))}>
            Join
          </Button>
        </div>
      ) : null}
      {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <span className="mr-auto">
          <Button tone="danger" icon={Trash2} onClick={() => attempt(() => onRemove(place))}>
            Remove {place.kind}
          </Button>
        </span>
        <Button onClick={onClose}>Cancel</Button>
        <SubmitButton disabled={!draft.name.trim()}>Save</SubmitButton>
      </div>
    </form>
  );
}
