"use client";

import { useState, type RefObject } from "react";
import { FileDown, FileSpreadsheet, ImageDown } from "lucide-react";
import type { Knotwork } from "@jfrusher/knotwork";
import { Button, Panel } from "@/components/ui/controls";
import { toCsv } from "@/lib/data/csv";
import { download } from "@/lib/data/file";
import { madeWith } from "@/lib/madeWith";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { allNeeds, BROUGHT_BY } from "@/lib/tables/sheet";
import { venueSheet } from "./venueSheet";

const PICTURE_PX = 1600;

/** The venue's whole document, made only when asked for: it brings the PDF library with it. */
export async function venuePackPdf(doc: Knotwork): Promise<Uint8Array> {
  const [{ renderVenuePack }, { browserFontSource }] = await Promise.all([import("@/lib/tables/render/pdf/venuePack"), import("@/lib/pdf/fontSource")]);
  return renderVenuePack(venueSheet(doc), { fontSource: browserFontSource(), generatedOn: madeWith() });
}

/** The drawing on screen as a PNG, without the box round whatever is picked. */
async function picture(drawing: SVGSVGElement): Promise<Blob> {
  const copy = drawing.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("[data-picked]").forEach((ring) => ring.remove());
  const { width, height } = drawing.viewBox.baseVal;
  const scale = PICTURE_PX / Math.max(width, height);
  copy.setAttribute("width", String(width * scale));
  copy.setAttribute("height", String(height * scale));
  // On its own a picture has no stylesheet to take the app's colours from.
  const page = getComputedStyle(document.documentElement);
  const svg = new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, name: string) => page.getPropertyValue(name).trim());

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ink = canvas.getContext("2d")!;
  ink.fillStyle = "#ffffff";
  ink.fillRect(0, 0, canvas.width, canvas.height);
  ink.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("The picture could not be made.");
  return blob;
}

/** Everything that can be taken away from Tables: the venue's document, the list of what is needed, and a picture. */
export function Exports({ drawing, setupName }: { drawing: RefObject<HTMLDivElement | null>; setupName: string }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const slug = (words: string, otherwise: string) => words.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || otherwise;
  const couple = slug(doc.event.coupleNames, "wedding");

  const make = async (what: string, name: string, work: () => Promise<Blob>) => {
    setNote(null);
    setBusy(true);
    try {
      download(name, await work());
    } catch (cause) {
      reportError(cause, what);
      setNote(cause instanceof Error ? cause.message : `The ${what} could not be made.`);
    } finally {
      setBusy(false);
    }
  };
  const needed = () => {
    const rows = allNeeds(venueSheet(doc));
    if (rows.length === 0) return setNote("There is nothing to count yet: put something on the table, and choose which tables are laid that way.");
    setNote(null);
    download(`${couple}-tables.csv`, toCsv(["What", "Who brings it", "Needed"], rows.map((row) => [row.name, BROUGHT_BY[row.brings], String(row.total)])), "text/csv");
  };

  return (
    <Panel title="Share it">
      <p className="mb-2 text-xs text-slate">The room, every table’s size and type, and what goes on each. No guest’s name is in it.</p>
      <div className="flex flex-wrap gap-2">
        <Button icon={FileDown} tone="primary" disabled={busy} onClick={() => void make("venue pack", `${couple}-tables-for-the-venue.pdf`, async () => new Blob([(await venuePackPdf(doc)) as BlobPart], { type: "application/pdf" }))}>
          {busy ? "Making it…" : "Everything for the venue"}
        </Button>
        <Button icon={FileSpreadsheet} onClick={needed}>List of what’s needed</Button>
        <Button icon={ImageDown} disabled={busy} onClick={() => void make("picture", `${couple}-${slug(setupName, "table")}.png`, () => picture(drawing.current!.querySelector("svg")!))}>Picture of this</Button>
      </div>
      {note ? <p role="alert" className="mt-2 text-xs text-slate">{note}</p> : null}
    </Panel>
  );
}
