"use client";

import { ToolUndo } from "@/components/shell/ToolUndo";
import { AskVenue } from "@/components/venues/AskVenue";
import { seatGuests } from "@/lib/guests/edit";
import { placeOf, placesIn } from "@/lib/guests/places";
import { stored } from "@/components/guests/GuestsPage";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { Guest } from "@/lib/model/types";
import { venueProblems, type VenueStock } from "@/lib/venues/page";
import { useEveningOnly } from "@/lib/rsvp/useEveningOnly";

const FIELD = "min-h-11 max-w-[11rem] rounded border border-charcoal/15 bg-parchment px-2 text-base text-charcoal focus:border-gold";

/** Seating on a phone: each table with who sits there, and anyone moved to another table in one tap. */
export function SeatingPhone() {
  const seating = useKnotworkStore((s) => readSeating(s.doc));
  const guests = useKnotworkStore((s) => readGuests(s.doc));
  const tables = Object.values(seating.tables).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  // Seating's own part of the wedding, which readSeating does not carry.
  const venueStock = useKnotworkStore((s) => (s.raw["seating"] as { venueStock?: VenueStock } | undefined)?.venueStock);
  const evening = useEveningOnly();
  const problems = venueStock ? venueProblems(Object.values(guests).filter((guest) => isComing(guest) && !evening.has(guest.id)).length, tables, venueStock) : [];
  const unseated = Object.values(guests).filter((guest) => isComing(guest) && !evening.has(guest.id) && !guest.assignedTableId);

  const places = placesIn(seating, guests);
  const placed = new Map(Object.values(guests).flatMap((guest) => {
    const id = placeOf(guest, places);
    return id ? [[guest.id, places.find((place) => place.id === id)!.called] as const] : [];
  }));

  const seat = (id: string, tableId: string | null) => {
    const next = seatGuests(stored(), [id], tableId);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "seating" });
  };

  const row = (guest: Guest) => {
    const name = guestName(guest);
    return (
      <li key={guest.id} className="flex items-center justify-between gap-2 py-1.5">
        <span className="min-w-0 truncate text-charcoal">
          {name}
          {placed.has(guest.id) ? <span className="block truncate text-xs text-slate">{placed.get(guest.id)}</span> : null}
        </span>
        <select aria-label={`${name}’s table`} value={guest.assignedTableId ?? ""} onChange={(event) => seat(guest.id, event.target.value || null)} className={FIELD}>
          <option value="">No table</option>
          {tables.map((table) => {
            const free = table.capacity - table.assignedGuestIds.filter(Boolean).length;
            return (
              <option key={table.id} value={table.id}>
                {table.label} — {free} free
              </option>
            );
          })}
        </select>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-28">
      <ToolUndo />
      <h1 className="text-2xl">Seating</h1>
      <p className="mt-1 text-sm text-slate">Move anyone to another table here. Drawing the room and placing tables is on a wider screen.</p>
      {problems.length ? (
        <ul className="mt-4 space-y-1 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm text-charcoal">
          {problems.map(({ id, message }) => (
            <li key={id}>{message}</li>
          ))}
        </ul>
      ) : null}
      {unseated.length ? (
        <section className="mt-5 rounded-xl border border-gold/50 bg-white p-3">
          <h2 className="text-lg">Still to seat · {unseated.length}</h2>
          <ul className="mt-1 divide-y divide-charcoal/5">{unseated.map(row)}</ul>
        </section>
      ) : null}
      {tables.map((table) => {
        const seated = table.assignedGuestIds.filter((id): id is string => Boolean(id && guests[id])).map((id) => guests[id]!);
        return (
          <details key={table.id} className="mt-2 rounded-xl border border-charcoal/10 bg-white px-3">
            <summary className="min-h-11 cursor-pointer py-2">
              <h2 className="inline text-lg text-charcoal">{table.label}</h2>
              <span className={`float-right text-sm ${seated.length > table.capacity ? "text-warn" : "text-slate"}`}>
                {seated.length} of {table.capacity}
              </span>
              <span className="block truncate text-xs text-slate">{seated.length ? seated.map((guest) => guest.firstName || guestName(guest)).join(", ") : "Nobody yet."}</span>
            </summary>
            {seated.length ? <ul className="divide-y divide-charcoal/5 pb-2">{seated.map(row)}</ul> : null}
          </details>
        );
      })}
      {tables.length === 0 ? <p className="mt-5 text-sm text-slate">No tables yet. Add them on a wider screen, where the room is drawn.</p> : null}
      <AskVenue className="mt-5 text-sm text-charcoal" />
    </div>
  );
}
