"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Button } from "@/components/ui/controls";
import { wantsStarter } from "@/lib/calculators/starters";
import { keepSeating, parseNames, tableNames } from "@/lib/calculators/seatingDemo";
import { readGuests } from "@/lib/model/slices";

const FIELD = "mt-1 block min-h-11 w-full rounded border border-charcoal/15 bg-white px-3 text-charcoal";
const SEATS = [6, 8, 10, 12];

/**
 * Names in, tables out, nothing stored until "keep this". Kept, the names and
 * tables are written to this browser's wedding and Seating opens on them.
 */
export function SeatingDemo() {
  const router = useRouter();
  const ready = useKnotworkStore((s) => s.status === "ready");
  const hasPlan = useKnotworkStore((s) => !wantsStarter("tables", s.doc) || Object.keys(readGuests(s.doc)).length > 0);
  const [text, setText] = useState("");
  const [seats, setSeats] = useState(8);
  const names = parseNames(text);
  const tables = tableNames(names, seats);

  function keep() {
    const { doc, raw } = useKnotworkStore.getState();
    useKnotworkStore.getState().setSlices(keepSeating(doc, raw, names, seats), { label: "the seating plan" });
    router.push("/seating");
  }

  return (
    <section aria-labelledby="demo-heading" className="mt-8 rounded-lg border border-gold/40 bg-parchment p-4 sm:p-6">
      <h2 id="demo-heading" className="text-xl text-charcoal">
        Paste your guests
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr]">
        <label className="block text-sm text-charcoal">
          One name per line, or straight from a spreadsheet column
          <textarea className={`${FIELD} py-2`} rows={8} value={text} onChange={(event) => setText(event.target.value)} placeholder={"Maya Patel\nTom Reilly\nGrace Okafor"} />
        </label>
        <label className="block text-sm text-charcoal">
          Seats at each table
          <select className={FIELD} value={seats} onChange={(event) => setSeats(Number(event.target.value))}>
            {SEATS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div aria-live="polite">
        {names.length > 0 ? (
          <>
            <p className="mt-6 text-charcoal">
              {names.length} {names.length === 1 ? "guest" : "guests"} on {tables.length} {tables.length === 1 ? "table" : "tables"}.
            </p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tables.map((guests, i) => (
                <li key={i} className="rounded-lg border border-charcoal/10 bg-white p-3">
                  <p className="mx-auto flex size-14 items-center justify-center rounded-full border border-gold text-sm text-charcoal">Table {i + 1}</p>
                  <ul className="mt-2 text-center text-sm text-slate">
                    {guests.map((name, j) => (
                      <li key={j}>{name}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      {hasPlan ? (
        <p className="mt-6 text-sm text-charcoal">
          This browser already has a wedding with guests or tables in it, so nothing here would replace it.{" "}
          <Link href="/seating" className="underline underline-offset-2 hover:text-gold">
            Open your seating plan
          </Link>
        </p>
      ) : (
        <div className="mt-6">
          <Button tone="primary" icon={ArrowRight} disabled={!ready || names.length === 0} onClick={keep}>
            Keep this and move the tables
          </Button>
          <p className="mt-2 text-sm text-slate">Saved in this browser only. No account.</p>
        </div>
      )}
    </section>
  );
}
