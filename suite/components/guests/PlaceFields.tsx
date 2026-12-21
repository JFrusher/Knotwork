"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, SelectField, TextField } from "@/components/ui/controls";
import type { NewPlace } from "@/lib/guests/edit";
import { PLACE_KINDS, type Place, type PlaceKind } from "@/lib/guests/places";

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
  const holders = places.filter((place) => place.kind === "group" || (draft.kind === "family" && place.kind === "subgroup"));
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
export function NewPlaceDialog({ start, who, places, onClose, onMake }: { start: NewPlace | null; who: string; places: readonly Place[]; onClose: () => void; onMake: (place: NewPlace) => void }) {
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
      <p className="text-sm text-slate">For {who}.</p>
      <NewPlaceFields draft={draft} onChange={setDraft} places={places} />
      {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onClose}>Cancel</Button>
        <button
          type="submit"
          disabled={!placeReady(draft)}
          className="inline-flex items-center gap-1.5 rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Make it
        </button>
      </div>
    </form>
  );
}
