"use client";

import { useMemo, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Check, Notice } from "@/components/ui/controls";
import { parseCsv, type CsvTable } from "@/lib/data/csv";
import { readTextFile } from "@/lib/data/file";
import {
  applyImport,
  guessMapping,
  guessRsvpMeaning,
  guessSideMeaning,
  MAPPABLE_FIELDS,
  MAX_ROWS,
  planImport,
  rsvpAnswers,
  sideAnswers,
  type FieldMapping,
} from "@/lib/data/guestImport";
import { partnerNames } from "@/lib/model/partners";
import { guestName } from "@/lib/model/slices";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useGuestImport } from "./guestImportPanel";
import { EYEBROW } from "@/components/ui/eyebrow";

/**
 * The one way a guest list comes in.
 *
 * Three steps: the file, what its columns and RSVP answers mean, and a preview
 * of exactly what will change — who is new, who is updated, whose name is
 * shared so nobody can tell which they are, and who is on the list but not in
 * the file. Nothing is written until the last button, and nobody is removed
 * unless they are ticked.
 */
export function GuestImport() {
  const open = useGuestImport((s) => s.open);
  const hide = useGuestImport((s) => s.hide);
  return (
    <Dialog open={open} onClose={hide} labelledBy="guest-import-title">
      <Steps onClose={hide} />
    </Dialog>
  );
}

interface Loaded {
  name: string;
  table: CsvTable;
}

const MEANINGS: Array<{ value: RsvpStatus; label: string }> = [
  { value: "confirmed", label: "Coming" },
  { value: "declined", label: "Not coming" },
  { value: "pending", label: "No answer yet" },
];

function Steps({ onClose }: { onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [mapping, setMapping] = useState<FieldMapping | null>(null);
  const [meaning, setMeaning] = useState<Record<string, RsvpStatus>>({});
  const [sideMeaning, setSideMeaning] = useState<Record<string, Side>>({});
  const target = useGuestImport((s) => s.target);
  // Re-read on every render the store causes, so a name typed in the Data
  // panel meanwhile names the sides here too.
  useKnotworkStore((s) => s.doc.event);
  const { event } = target.read();
  const [nameA, nameB] = partnerNames(event);
  const [step, setStep] = useState<"file" | "columns" | "check" | "done">("file");
  const [problem, setProblem] = useState<string | null>(null);
  const [add, setAdd] = useState<Set<string>>(new Set());
  const [remove, setRemove] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File) {
    setProblem(null);
    try {
      const table = parseCsv(await readTextFile(file));
      if (table.rows.length === 0) throw new Error(`${file.name} has a header row and nothing under it.`);
      if (table.rows.length > MAX_ROWS) {
        throw new Error(`${file.name} has ${table.rows.length} rows — the most a guest list can hold is ${MAX_ROWS}.`);
      }
      const guessed = guessMapping(table.headers);
      setLoaded({ name: file.name, table });
      setMapping(guessed);
      setMeaning(guessRsvpMeaning(rsvpAnswers(table, guessed)));
      setSideMeaning(guessSideMeaning(sideAnswers(table, guessed), event));
      setStep("columns");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
  }

  // Read when the preview is built, not before: the list may have changed
  // since the dialog opened.
  const plan = useMemo(() => {
    if (step !== "check" || !loaded || !mapping) return null;
    return planImport(
      loaded.table,
      mapping,
      { rsvp: meaning, side: sideMeaning },
      target.read().guests,
    );
  }, [step, loaded, mapping, meaning, sideMeaning, target]);

  // A dry run of the import itself, so the seats promised are the seats given.
  const written = plan ? applyImport(plan, { add, remove }, target.read().seating) : null;
  const atTables = plan?.places.filter((place) => place.table && written && place.guestId in written.guests) ?? [];
  const unseated = atTables.filter((place) => !(written?.guests[place.guestId] as Guest | undefined)?.assignedTableId);
  const before = (target.read().seating as { tables?: object } | undefined)?.tables ?? {};
  const newTables = Object.entries((written?.seating?.["tables"] ?? {}) as Record<string, { label: string }>)
    .filter(([id]) => !(id in before))
    .map(([, table]) => table.label);
  const seated = atTables.length - unseated.length;
  const joining = plan?.places.filter((place) => place.family || place.group).length ?? 0;
  const noDiet = plan?.added.filter((guest) => !guest.dietaryRaw).length ?? 0;

  const leaving = plan?.updated.filter((guest) => guest.rsvpStatus === "declined" && guest.assignedTableId).length ?? 0;

  function commit() {
    if (!plan) return;
    target.commit(applyImport(plan, { add, remove }, target.read().seating));
    const parts = [
      `${plan.added.length + add.size} new`,
      `${plan.updated.length} updated`,
      remove.size > 0 ? `${remove.size} removed` : null,
    ].filter(Boolean);
    setSummary(`${parts.join(", ")}.`);
    setStep("done");
  }

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  return (
    <div className="p-6 sm:p-8">
      <h2 id="guest-import-title" className="text-2xl">
        Import guests
      </h2>
      {problem ? (
        <div className="mt-4">
          <Notice tone="danger">{problem}</Notice>
        </div>
      ) : null}

      {step === "file" ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-slate">
            A CSV from Bridebook, Hitched, The Knot, Joy, Zola or your own spreadsheet. It is read here in your
            browser, not uploaded, and you will see exactly what changes before anything does.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => input.current?.click()} icon={FileUp} tone="primary">
              Choose a CSV file
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
          <input
            ref={input}
            type="file"
            accept=".csv,text/csv"
            aria-label="Guest list CSV"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void choose(file);
            }}
          />
        </div>
      ) : null}

      {step === "columns" && loaded && mapping ? (
        <div className="mt-4 space-y-5">
          <p className="text-sm text-slate">
            {loaded.table.rows.length} {loaded.table.rows.length === 1 ? "row" : "rows"} in {loaded.name}. Point
            each field at the right column — leave one blank and it is not imported.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {MAPPABLE_FIELDS.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <span className="w-24 shrink-0 text-slate">{label}</span>
                <select
                  value={mapping[key] ?? ""}
                  onChange={(e) => {
                    const next = { ...mapping, [key]: e.target.value || null };
                    setMapping(next);
                    if (key === "rsvp") setMeaning(guessRsvpMeaning(rsvpAnswers(loaded.table, next)));
                    if (key === "side") setSideMeaning(guessSideMeaning(sideAnswers(loaded.table, next), event));
                  }}
                  className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-charcoal"
                >
                  <option value="">—</option>
                  {loaded.table.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {Object.keys(meaning).length > 0 ? (
            <Answers
              legend="What the RSVP answers mean"
              meaning={meaning}
              options={MEANINGS}
              onChange={(answer, value) => setMeaning({ ...meaning, [answer]: value })}
            />
          ) : null}

          {Object.keys(sideMeaning).length > 0 ? (
            <Answers
              legend="Whose side each answer means"
              meaning={sideMeaning}
              options={[
                { value: "a", label: `${nameA}’s side` },
                { value: "b", label: `${nameB}’s side` },
                { value: "both", label: "Both sides" },
                { value: "", label: "Not said" },
              ]}
              onChange={(answer, value) => setSideMeaning({ ...sideMeaning, [answer]: value })}
            />
          ) : null}

          <Preview table={loaded.table} mapping={mapping} meanings={{ rsvp: meaning, side: sideMeaning }} />

          {!mapping.firstName && !mapping.fullName ? (
            <Notice tone="danger">Choose the column with the guests’ names — first name, or a whole name.</Notice>
          ) : null}
          <div className="flex gap-2">
            <Button
              onClick={() => {
                // Ticks made against an earlier reading of the file do not carry over.
                setAdd(new Set());
                setRemove(new Set());
                setStep("check");
              }}
              tone="primary"
              disabled={!mapping.firstName && !mapping.fullName}
            >
              See what will change
            </Button>
            <Button onClick={() => setStep("file")}>Back</Button>
          </div>
        </div>
      ) : null}

      {step === "check" && plan ? (
        <div className="mt-4 space-y-5">
          <p className="text-sm text-charcoal">
            {plan.added.length} new, {plan.updated.length} updated, {plan.unchanged} unchanged
            {plan.skipped > 0 ? `, and ${plan.skipped} ${plan.skipped === 1 ? "row" : "rows"} with no name skipped` : ""}.{" "}
            {leaving === 0 ? "Nobody is unseated." : `${leaving === 1 ? "One guest is" : `${leaving} guests are`} not coming and ${leaving === 1 ? "leaves" : "leave"} their seat.`}
            {joining > 0 ? ` ${joining === 1 ? "One guest joins" : `${joining} guests join`} the household or group in the file.` : ""}
            {seated > 0 ? ` ${seated === 1 ? "One guest gets a seat" : `${seated} guests get a seat`}.` : ""}
            {newTables.length > 0 ? ` New in the room: ${newTables.join(", ")}.` : ""}
          </p>

          {unseated.length > 0 ? (
            <p className="text-sm text-charcoal">
              Not seated, because the table is full or not in your room: {[...new Set(unseated.map((place) => place.table))].join(", ")} ({unseated.length}{" "}
              {unseated.length === 1 ? "guest" : "guests"}). Seat them in Seating.
            </p>
          ) : null}

          {plan.repeated.length > 0 ? (
            <p className="text-sm text-charcoal">In the file more than once: {plan.repeated.join(", ")}. Each row is added as its own guest.</p>
          ) : null}
          {noDiet > 0 ? (
            <p className="text-sm text-slate">
              {noDiet === 1 ? "One new guest has" : `${noDiet} new guests have`} no dietary note. Worth asking before the caterer does.
            </p>
          ) : null}

          <Names title="New" guests={plan.added} />
          <Names title="Updated" guests={plan.updated} />

          {plan.ambiguous.length > 0 ? (
            <Choices
              title="Share a name with more than one guest already on your list"
              hint="Nothing says which of them these are, so none of them has been changed. Tick any who are someone new, to add them."
              guests={plan.ambiguous}
              chosen={add}
              onToggle={(id) => setAdd((s) => toggle(s, id))}
            />
          ) : null}

          {plan.replaceable.length > 0 ? (
            <Check
              label="Replace my list: remove everyone not in this file"
              checked={plan.replaceable.length > 0 && plan.replaceable.every((guest) => remove.has(guest.id))}
              onChange={(on) => setRemove(new Set(on ? plan.replaceable.map((guest) => guest.id) : []))}
            />
          ) : null}

          {plan.missing.length > 0 ? (
            <Choices
              title="On your list, not in this file"
              hint="Kept unless you tick them. Ticked, they are removed from the wedding — and from their table and their groups."
              guests={plan.missing}
              chosen={remove}
              onToggle={(id) => setRemove((s) => toggle(s, id))}
            />
          ) : null}

          <div className="flex gap-2">
            <Button onClick={commit} tone="primary" icon={FileUp}>
              Import
            </Button>
            <Button onClick={() => setStep("columns")}>Back</Button>
          </div>
        </div>
      ) : null}

      {step === "done" ? (
        <div className="mt-4 space-y-4">
          <Notice tone="ok">Imported: {summary}</Notice>
          <Button onClick={onClose} tone="primary">
            Done
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** The first five rows as they will be read, so a wrong column shows before it matters. */
function Preview({ table, mapping, meanings }: { table: CsvTable; mapping: FieldMapping; meanings: Parameters<typeof planImport>[2] }) {
  const sample = planImport({ headers: table.headers, rows: table.rows.slice(0, 5) }, mapping, meanings, {});
  const rows = sample.added.map((guest) => {
    const place = sample.places.find((each) => each.guestId === guest.id);
    return {
      Name: guestName(guest),
      RSVP: mapping.rsvp ? (MEANINGS.find((each) => each.value === guest.rsvpStatus)?.label ?? "") : "",
      Email: guest.email,
      Dietary: guest.dietaryRaw,
      "Main course": guest.entree,
      Household: place?.family ?? "",
      Group: place?.group ?? "",
      Table: place?.table ?? "",
      Child: guest.child ? "Yes" : "",
      Notes: guest.notes,
    };
  });
  const columns = (Object.keys(rows[0] ?? {}) as Array<keyof (typeof rows)[number]>).filter((column) => rows.some((row) => row[column]));
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className={`mb-1 text-slate ${EYEBROW}`}>First {rows.length === 1 ? "row" : `${rows.length} rows`}, as they will be read</h3>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Preview of the first rows">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className="whitespace-nowrap pr-4 font-medium text-charcoal">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-t border-charcoal/10">
                {columns.map((column) => (
                  <td key={column} className="max-w-48 truncate pr-4 text-slate">
                    {row[column]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Each distinct answer in a column, and what the couple says it means. */
function Answers<T extends string>({
  legend,
  meaning,
  options,
  onChange,
}: {
  legend: string;
  meaning: Record<string, T>;
  options: Array<{ value: T; label: string }>;
  onChange: (answer: string, value: T) => void;
}) {
  return (
    <fieldset>
      <legend className={`mb-2 text-slate ${EYEBROW}`}>{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(meaning).map(([answer, value]) => (
          <label key={answer} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-charcoal" title={answer}>
              “{answer}”
            </span>
            <select
              value={value}
              onChange={(e) => onChange(answer, e.target.value as T)}
              className="rounded border border-charcoal/15 bg-parchment px-2 py-1 text-charcoal"
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Names({ title, guests }: { title: string; guests: Guest[] }) {
  if (guests.length === 0) return null;
  return (
    <section>
      <h3 className={`mb-1 text-slate ${EYEBROW}`}>
        {title} ({guests.length})
      </h3>
      <p className="max-h-24 overflow-auto text-sm text-slate">{guests.map(guestName).join(", ")}</p>
    </section>
  );
}

function Choices({
  title,
  hint,
  guests,
  chosen,
  onToggle,
}: {
  title: string;
  hint: string;
  guests: Guest[];
  chosen: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className={`mb-1 text-slate ${EYEBROW}`}>
        {title} ({guests.length})
      </legend>
      <p className="mb-2 text-sm text-slate">{hint}</p>
      <ul className="max-h-48 space-y-1 overflow-auto rounded border border-charcoal/10 p-2">
        {guests.map((guest) => (
          <li key={guest.id}>
            <Check label={guestName(guest)} checked={chosen.has(guest.id)} onChange={() => onToggle(guest.id)} />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
