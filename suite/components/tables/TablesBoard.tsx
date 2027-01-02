"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Button, Check, Panel, Segmented, SelectField, TextField } from "@/components/ui/controls";
import { NumberInput } from "@/components/ui/NumberInput";
import { ToolUndo } from "@/components/shell/ToolUndo";
import type { TableShapeSource } from "@/apps/seating/utils/seatPositions";
import { TABLE_TYPE_LIST } from "@/apps/seating/utils/tableTypes";
import { useSeating, useStatus, useTableSetups, useWriters } from "@/lib/model/useSuite";
import { BRINGS, type Brings, type SetupItem, type SetupItemKind, type TableSetups } from "@/lib/model/types";
import { addItem, forgetVenue, keepOwn, takeVenues, addSetup, removeItem, removeSetup, renameSetup, setCloth, updateItem, layTable } from "@/lib/tables/actions";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { EXAMPLES } from "@/lib/tables/examples";
import { CLOTH, KINDS, type Where } from "@/lib/tables/kinds";
import { needs } from "@/lib/tables/needs";
import { placesAround } from "@/lib/tables/places";
import { LayItself } from "./LayItself";
import { Exports } from "./Exports";
import { VenueNews } from "./VenueNews";
import { asDrawn, followsPrint, PRINTED_WORDS } from "./drawn";
import { inCentimetres } from "./venueSheet";
import { OnePlace, WholeTable, type Editing } from "./TableDrawing";

const BRINGS_WORDS: Record<Brings, string> = { venue: "The venue", us: "Us", supplier: "A supplier" };
const SIZE_WORDS = { width: "Width (cm)", height: "Depth (cm)", turn: "Turn (°)" };
const WHERE_WORDS: Record<Where, string> = { place: "At each place", middle: "In the middle" };

/**
 * How each table is laid. A place is designed once and drawn at every chair of
 * whichever table is on screen; the things in the middle are drawn once.
 */
export function TablesBoard() {
  const status = useStatus();
  const slice = useTableSetups();
  const seating = useSeating();
  const wedding = useKnotworkStore((state) => state.doc);
  const { setTableSetups } = useWriters();
  const [setupId, setSetupId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [view, setView] = useState<"table" | "place">("table");
  const [shape, setShape] = useState("");
  const drawing = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  if (status !== "ready") return null;

  const write = (next: TableSetups, label: string) => setTableSetups(next, { label });
  const start = (exampleId: string) => {
    const made = addSetup(slice, exampleId);
    write(made.slice, "a new table setup");
    setSetupId(made.id);
    setItemId(null);
  };

  const setup = slice.setups.find((candidate) => candidate.id === setupId) ?? slice.setups[0];
  const starters = (
    <div className="flex flex-wrap gap-2">
      {EXAMPLES.map((example) => <Button key={example.id} onClick={() => start(example.id)}>{example.name}</Button>)}
      <Button icon={Plus} onClick={() => start("blank")}>Start empty</Button>
    </div>
  );

  if (!setup) {
    return (
      <div data-tour="tables.editor" className="mx-auto max-w-2xl p-6">
        <ToolUndo />
        <h2 className="font-serif text-2xl text-charcoal">Lay your tables</h2>
        <div className="my-4"><LayItself /></div>
        <p className="mb-3 text-sm text-slate">Start from one of these, then change anything.</p>
        {starters}
      </div>
    );
  }

  const ppu = seating.settings.pixelsPerUnit;
  const tables = Object.values(seating.tables).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const mine = tables.filter((table) => setup.tableIds.includes(table.id));
  // What is drawn: a plain shape if one is picked, else the first table laid this way, else a round one.
  const shown: TableShapeSource = shape
    ? { type: shape, capacity: TABLE_TYPE_LIST.find((type) => type.id === shape)!.defaultCapacity }
    : (mine[0] ?? { type: "round", capacity: 8 });
  // Drawn in the couple's colours and paper sizes; what is written back is only what they change.
  const drawn = asDrawn(setup, wedding);
  const item = [...drawn.place, ...drawn.middle].find((candidate) => candidate.id === itemId);

  const editing: Editing = {
    selected: itemId,
    onSelect: setItemId,
    onMove: (id, x, y) => write(updateItem(slice, setup.id, id, { x, y }), "moving things on the table"),
    onRemove: (id) => {
      write(removeItem(slice, setup.id, id), "removing something from the table");
      setItemId(null);
      // What had the focus is gone, and the top of the page is no place to be sent.
      drawing.current?.focus();
    },
  };
  const add = (kind: SetupItemKind) => {
    const made = addItem(slice, setup.id, kind);
    write(made.slice, "adding something to the table");
    setItemId(made.id);
  };
  const patch = (change: Partial<SetupItem>) => write(updateItem(slice, setup.id, item!.id, change), "changing something on the table");
  const rows = needs(setup, mine.map((table) => placesAround(inCentimetres(table, ppu)).length));

  return (
    <div data-tour="tables.editor" className="flex flex-col lg:h-[calc(100dvh-var(--shell-header-h))] lg:flex-row">
      <ToolUndo />
      <div className="order-2 overflow-y-auto border-charcoal/10 p-4 lg:order-1 lg:w-64 lg:shrink-0 lg:border-r">
        <h2 className="sr-only">{setup.name || "Unnamed"}</h2>
        <Panel title="Add">
          {(["place", "middle"] as const).map((where) => (
            <div key={where} className="mb-3">
              <p className="mb-1 text-xs text-slate">{WHERE_WORDS[where]}</p>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(KINDS) as SetupItemKind[]).filter((kind) => KINDS[kind].where === where).map((kind) => (
                  <Button key={kind} onClick={() => add(kind)}>{KINDS[kind].name}</Button>
                ))}
              </div>
            </div>
          ))}
        </Panel>
        <Panel title="Another setup">{starters}</Panel>
      </div>

      <div className="order-1 flex min-w-0 flex-1 flex-col gap-3 p-4 lg:order-2">
        <div className="flex flex-wrap gap-2">
          {slice.setups.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              aria-pressed={candidate.id === setup.id}
              onClick={() => { setSetupId(candidate.id); setItemId(null); }}
              className="min-h-9 rounded-full border border-charcoal/15 px-3 text-sm text-charcoal aria-pressed:border-gold aria-pressed:bg-gold/15"
            >
              {candidate.name || "Unnamed"}
            </button>
          ))}
        </div>
        {setup.from ? (
          <VenueNews
            key={setup.id}
            from={setup.from}
            onTake={(now) => write(takeVenues(slice, setup.id, now), "using the venue’s new setup")}
            onKeep={(now) => write(keepOwn(slice, setup.id, now), "keeping your own setup")}
            onForget={() => write(forgetVenue(slice, setup.id), "no longer checking the venue")}
          />
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56"><Segmented value={view} onChange={setView} options={[{ value: "table", label: "Whole table" }, { value: "place", label: "One place" }]} /></div>
          {view === "table" ? (
            <SelectField
              label="Shown on"
              value={shape}
              onChange={setShape}
              options={[{ value: "", label: mine[0] ? mine[0].label : "Round" }, ...TABLE_TYPE_LIST.map((type) => ({ value: type.id, label: `${type.label} shape` }))]}
            />
          ) : null}
        </div>
        <div ref={drawing} tabIndex={-1} className="h-[70vw] max-h-[60vh] min-h-64 rounded-lg border border-charcoal/10 bg-parchment p-2 lg:h-auto lg:max-h-none lg:flex-1">
          {view === "table" ? <WholeTable table={inCentimetres(shown, ppu)} setup={drawn} editing={editing} /> : <OnePlace setup={drawn} editing={editing} />}
        </div>
        <p className="text-xs text-slate">Drag anything to move it, or pick it and use the arrow keys. Moving one thing at a place moves it at every chair.</p>
      </div>

      <div className="order-3 overflow-y-auto border-charcoal/10 p-4 lg:w-72 lg:shrink-0 lg:border-l">
        {item ? (
          <Panel title={item.name || KINDS[item.kind].name} right={<Button icon={Trash2} tone="danger" onClick={() => editing.onRemove(item.id)}>Remove</Button>}>
            <div className="space-y-2">
              <TextField label="Name" value={item.name} onChange={(name) => patch({ name })} />
              <div className="grid grid-cols-3 gap-2">
                {(["width", "height", "turn"] as const).map((field) => (
                  <label key={field} className="block text-xs text-slate">
                    {SIZE_WORDS[field]}
                    <NumberInput
                      key={`${item.id}-${item[field]}`}
                      label={SIZE_WORDS[field]}
                      value={item[field]}
                      step={field === "turn" ? 5 : 0.5}
                      className="mt-1 w-full rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold"
                      // A size of nothing could not be drawn, so it goes back to the usual one.
                      // Both sides are written, so that one typed over a printed size keeps the other.
                      onCommit={(value) => patch(field === "turn" ? { turn: value ?? 0 } : { width: item.width, height: item.height, [field]: value || KINDS[item.kind][field] })}
                    />
                  </label>
                ))}
              </div>
              {followsPrint([...setup.place, ...setup.middle].find((stored) => stored.id === item.id)!, wedding.stationery) ? (
                <p className="text-xs text-slate">The size of your {PRINTED_WORDS[item.kind]}, from <Link href="/stationery" className="underline">Stationery</Link>.</p>
              ) : null}
              <label className="flex items-center gap-2 text-xs text-slate">
                Colour
                <input type="color" value={item.colour || KINDS[item.kind].colour} onChange={(e) => patch({ colour: e.target.value })} />
              </label>
              <SelectField label="Who brings it" value={item.brings} onChange={(brings) => patch({ brings })} options={BRINGS.map((value) => ({ value, label: BRINGS_WORDS[value] }))} />
            </div>
          </Panel>
        ) : null}
        <Panel title="This setup">
          <TextField label="Setup name" value={setup.name} onChange={(name) => write(renameSetup(slice, setup.id, name), "renaming a table setup")} />
          <label className="mt-2 flex items-center gap-2 text-xs text-slate">
            Tablecloth
            <input ref={picker} type="color" value={drawn.cloth || CLOTH} onChange={(e) => write(setCloth(slice, setup.id, e.target.value), "changing the tablecloth")} />
          </label>
          {setup.cloth ? (
            <div className="mt-2">
              {/* The button goes once pressed, so the keyboard moves to the picker. */}
              <Button onClick={() => { picker.current?.focus(); write(setCloth(slice, setup.id, null), "changing the tablecloth"); }}>Usual tablecloth</Button>
            </div>
          ) : null}
          <div className="mt-2">
            <Button icon={Trash2} tone="danger" onClick={() => { write(removeSetup(slice, setup.id), "removing a table setup"); setSetupId(null); setItemId(null); }}>
              Remove this setup
            </Button>
          </div>
        </Panel>
        {mine.length > 0 ? (
          <Panel title={`You need, for ${mine.length} ${mine.length === 1 ? "table" : "tables"}`}>
            <table className="w-full text-sm text-charcoal">
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.name}-${row.brings}`}>
                    <th scope="row" className="py-0.5 text-left font-normal">{row.name}</th>
                    <td className="text-xs text-slate">{BRINGS_WORDS[row.brings]}</td>
                    <td className="text-right tabular-nums">{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        ) : null}
        <Exports drawing={drawing} setupName={setup.name} />
        <Panel title="Tables laid this way">
          {tables.length === 0 ? (
            <p className="text-sm text-slate">No tables yet. Add them in <Link href="/seating" className="underline">Seating</Link>.</p>
          ) : (
            <>
            <div className="mb-2">
              <Button onClick={() => write(tables.reduce((next, table) => layTable(next, setup.id, table.id, true), slice), "choosing tables for a setup")}>Lay every table this way</Button>
            </div>
            <ul className="space-y-1">
              {tables.map((table) => (
                <li key={table.id}>
                  <Check label={table.label} checked={setup.tableIds.includes(table.id)} onChange={(on) => write(layTable(slice, setup.id, table.id, on), "choosing tables for a setup")} />
                </li>
              ))}
            </ul>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
