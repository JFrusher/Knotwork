"use client";

import { longDate, todayIso } from "@/lib/dates";
import { changeGuests, type GuestChange } from "@/lib/guests/edit";
import { guestName, readGuests } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { stored } from "./GuestsPage";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";

/** After the day: who came, what they gave, and whether they have been thanked. */
export function ThankYous() {
  const guests = useKnotworkStore((s) => readGuests(s.doc));
  const came = Object.values(guests)
    .filter((guest) => guest.rsvpStatus === "confirmed")
    .sort((a, b) => guestName(a).localeCompare(guestName(b)));
  if (came.length === 0) return null;
  const thanked = came.filter((guest) => guest.thankedOn).length;

  const change = (id: string, what: GuestChange, label: string) =>
    useKnotworkStore.getState().setSlice("guests", changeGuests(stored(), [id], what).guests, { label });

  return (
    <details className="mt-10 rounded-xl border border-charcoal/10 bg-white p-4">
      <summary className="cursor-pointer font-display text-xl text-charcoal">
        Thank-yous <span className="text-sm text-slate">· {thanked} of {came.length} thanked</span>
      </summary>
      <p className="mt-1 text-sm text-slate">Everyone who said yes. Write down what they gave, and tick them off as each note goes.</p>
      <ul className="mt-3 divide-y divide-charcoal/5">
        {came.map((guest) => {
          const name = guestName(guest);
          return (
            <li key={guest.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="w-48 min-w-0 truncate text-charcoal">{name}</span>
              <input
                aria-label={`What ${name} gave`}
                placeholder="What they gave"
                value={guest.gift}
                onChange={(event) => change(guest.id, { gift: event.target.value }, "a gift")}
                className={`${CONTROL} min-w-0 flex-1`}
              />
              <label className="flex items-center gap-2 text-sm text-slate">
                <input
                  type="checkbox"
                  checked={Boolean(guest.thankedOn)}
                  onChange={(event) => change(guest.id, { thankedOn: event.target.checked ? todayIso() : "" }, "a thank-you")}
                />
                {guest.thankedOn ? `Thanked ${longDate(guest.thankedOn)}` : "Thanked"}
              </label>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
