"use client";

import { useRef, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { dietaryLabel, dietaryNeeds } from "@/lib/model/dietary";
import { householdAddress, householdId } from "@/lib/guests/households";
import { NO_GROUP, NO_HOUSEHOLD, type GuestChange } from "@/lib/guests/edit";
import { placeOf, type Place } from "@/lib/guests/places";
import type { GuestRow } from "@/lib/guests/list";
import { invitedWith } from "@/lib/rsvp/dining";
import type { RsvpEvent } from "@/lib/rsvp/settings";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";
import { CONTROL, REPLIES } from "./fields";
import { PlaceOptions } from "./PlaceFields";

/** Everything about one guest, beside the list. Each field is saved as it is left. */
export function GuestPanel({
  row,
  guests,
  sides,
  events,
  tables,
  places,
  evening,
  change,
  onSeat,
  onPlace,
  onRemove,
  onClose,
}: {
  row: GuestRow | null;
  guests: Record<string, Guest>;
  sides: Array<{ value: Side; label: string }>;
  events: RsvpEvent[];
  tables: Array<{ id: string; label: string; free: number }>;
  places: Place[];
  evening: boolean;
  change: (ids: readonly string[], what: GuestChange, label: string) => void;
  onSeat: (tableId: string | null) => void;
  onPlace: (value: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  // A field is saved as it is left, and Safari does not focus a clicked button. Only a field: a button keeps the focus it was given back.
  const leaveField = () => {
    const at = document.activeElement;
    if (at instanceof HTMLElement && at.matches("input, textarea")) at.blur();
  };
  /** Points at what was typed and cannot be stored, rather than drop it. */
  const held = () => {
    const bad = body.current!.querySelector<HTMLInputElement>("input:invalid");
    bad?.focus();
    bad?.reportValidity();
  };
  const close = () => {
    const dialog = body.current!.closest("dialog")!;
    if (body.current!.querySelector("input:invalid")) {
      // Chrome shuts on a second Escape whatever it is told, so open it again; the field keeps what was typed.
      if (!dialog.open) dialog.showModal();
      held();
      return;
    }
    leaveField();
    onClose();
  };
  return (
    <Dialog open={row !== null} onClose={close} labelledBy="guest-panel-title" width="max-w-md max-sm:mb-0 sm:mr-4">
      <div ref={body}>
        {row ? (
          <Fields
            {...{ row, guests, sides, events, tables, places, evening, change, onSeat, onPlace, close }}
            onRemove={() => {
              leaveField();
              onRemove();
            }}
          />
        ) : null}
      </div>
    </Dialog>
  );
}

function Fields({
  row,
  guests,
  sides,
  events,
  tables,
  places,
  evening,
  change,
  onSeat,
  onPlace,
  onRemove,
  close,
}: Omit<Parameters<typeof GuestPanel>[0], "row" | "onClose"> & { row: GuestRow; close: () => void }) {
  const { guest, name } = row;
  const one = (what: GuestChange, label: string) => change([guest.id], what, label);
  const rename = (to: Partial<Pick<Guest, "firstName" | "lastName" | "email" | "child">>, label: string) =>
    one({ firstName: guest.firstName, lastName: guest.lastName, email: guest.email, ...to }, label);
  const household = Object.values(guests).filter((other) => householdId(other, guests) === householdId(guest, guests)).map((other) => other.id);
  const invited = events.length > 0 ? invitedWith(guest, guests, events).map((e) => e.id) : [];
  const at = { group: placeOf({ ...guest, familyId: null }, places), household: guest.familyId ?? "" };
  // The requirement read from their words, where it says something the words do not.
  const needs = dietaryNeeds(guest).filter((key) => key !== "other" && dietaryLabel(key).toLowerCase() !== guest.dietaryRaw.trim().toLowerCase());

  return (
    <div className="p-6">
      <h2 id="guest-panel-title" className="font-display text-2xl text-charcoal">
        {name}
      </h2>
      {row.plusOne ? <p className="text-xs text-slate">{row.plusOne}</p> : null}
      {row.online ? <p className="text-xs text-slate">Answered through the RSVP link</p> : null}

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
        <Labelled label="Reply">
          <select aria-label={`Reply from ${name}`} value={guest.rsvpStatus} onChange={(event) => one({ rsvpStatus: event.target.value as RsvpStatus }, "a reply")} className={CONTROL}>
            {REPLIES.map((reply) => (
              <option key={reply.value} value={reply.value}>
                {reply.label}
              </option>
            ))}
          </select>
        </Labelled>
        <Labelled label="Table">
          <select aria-label={`${name}’s table`} disabled={evening} title={evening ? "Evening guests are not given a chair" : undefined} value={guest.assignedTableId ?? ""} onChange={(event) => onSeat(event.target.value === "" ? null : event.target.value)} className={CONTROL}>
            <option value="">No table</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id} disabled={table.free <= 0 && table.id !== guest.assignedTableId}>
                {table.label}
                {table.id === guest.assignedTableId ? "" : ` — ${table.free > 0 ? `${table.free} free` : "full"}`}
              </option>
            ))}
          </select>
        </Labelled>
        {events.length > 0 ? (
          <span role="group" aria-label={`What ${name} is invited to`} className="col-span-2 flex flex-wrap gap-x-3 gap-y-1">
            {events.map((e) => (
              <label key={e.id} className="flex items-center gap-1 text-sm text-charcoal">
                <input
                  type="checkbox"
                  checked={invited.includes(e.id)}
                  // None ticked means "the usual" to every reader, so the last tick stays.
                  disabled={invited.length === 1 && invited[0] === e.id}
                  onChange={(event) => one({ invitedTo: event.target.checked ? [...invited, e.id] : invited.filter((id) => id !== e.id) }, "an invitation")}
                />
                {e.name}
              </label>
            ))}
          </span>
        ) : null}
        <Labelled label="Food">
          <Text label={`What ${name} eats`} value={guest.dietaryRaw} onCommit={(dietaryRaw) => one({ dietaryRaw }, "a dietary note")} />
          {needs.length > 0 ? <span>{needs.map(dietaryLabel).join(", ")}</span> : null}
        </Labelled>
        <Labelled label="Main course">
          <Text label={`${name}’s main course`} value={guest.entree} onCommit={(entree) => one({ entree }, "a main course")} />
        </Labelled>
        <Labelled label="Side">
          <select aria-label={`${name}’s side`} value={guest.side} onChange={(event) => one({ side: event.target.value as Side }, "a side")} className={CONTROL}>
            {sides.map((side) => (
              <option key={side.value} value={side.value}>
                {side.label}
              </option>
            ))}
          </select>
        </Labelled>
        <Labelled label="Known as">
          <Text label={`What the stationery calls ${name}`} value={guest.knownAs} onCommit={(knownAs) => one({ knownAs }, "what they are known as")} />
        </Labelled>
        {(["group", "household"] as const).map((of) => (
          <Labelled key={of} label={of === "group" ? "Group" : "Household"}>
            <select aria-label={`${name}’s ${of}`} value={at[of]} onChange={(event) => onPlace(event.target.value || (of === "group" ? NO_GROUP : NO_HOUSEHOLD))} className={CONTROL}>
              <option value="">None</option>
              <PlaceOptions places={places} of={of} />
            </select>
          </Labelled>
        ))}
        <Labelled label="First name">
          <Text required value={guest.firstName} onCommit={(firstName) => rename({ firstName }, "a name")} />
        </Labelled>
        <Labelled label="Last name">
          <Text value={guest.lastName} onCommit={(lastName) => rename({ lastName }, "a name")} />
        </Labelled>
        <Labelled label="Email" wide>
          <Text type="email" value={guest.email} onCommit={(email) => rename({ email }, "an email")} />
        </Labelled>
        <label className="col-span-2 flex items-center gap-2 text-sm text-charcoal">
          <input type="checkbox" checked={guest.child ?? false} onChange={(event) => rename({ child: event.target.checked }, "a child tick")} />
          Child
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-xs text-slate">
          Postal address
          {/* Keyed on the stored words, so an undo shows through. */}
          <textarea
            key={householdAddress(guest, guests)}
            rows={4}
            defaultValue={householdAddress(guest, guests)}
            onBlur={(event) => {
              if (event.target.value !== event.target.defaultValue) change(household, { postalAddress: event.target.value.trim() }, "an address");
            }}
            className={CONTROL}
          />
          {household.length > 1 ? <span>One address for their household of {household.length}.</span> : null}
        </label>
      </div>
      {guest.tags.length > 0 ? <p className="mt-3 text-xs text-slate">Tags: {guest.tags.join(", ")}</p> : null}

      <div className="mt-4 flex justify-between gap-2">
        <Button tone="danger" icon={Trash2} onClick={onRemove}>
          Take off the list
        </Button>
        <Button onClick={close}>Done</Button>
      </div>
    </div>
  );
}

function Labelled({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs text-slate ${wide ? "col-span-2" : ""}`}>
      {label}
      {children}
    </label>
  );
}

/** Saved when left, or on Enter. Keyed on the stored words, so an undo shows through. */
function Text({ label, value, type = "text", required, onCommit }: { label?: string; value: string; type?: "text" | "email"; required?: boolean; onCommit: (to: string) => void }) {
  return (
    <input
      key={value}
      type={type}
      required={required}
      // Spaces alone are no name.
      pattern={required ? ".*\\S.*" : undefined}
      aria-label={label}
      defaultValue={value}
      onBlur={(event) => {
        const to = event.target.value.trim();
        // A blank name or half an email is not stored; closing the panel points at it.
        if (to !== value && event.target.validity.valid) onCommit(to);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className={`${CONTROL} w-full`}
    />
  );
}
