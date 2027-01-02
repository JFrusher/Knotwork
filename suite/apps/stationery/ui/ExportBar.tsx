import { homePaper } from "../core/units";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { hasErrors, type Issue } from "../core/geometry/validate";
import type { GuestWarning } from "../core/imposition/paginate";
import { buildJob } from "../core/job";
import { hasBackSide } from "../core/imposition/duplex";
import {
  backCorrection,
  describeScale,
  effectiveScale,
  isNotableDrift,
} from "../core/print/printerProfile";
import type { MissingAsset } from "../core/template/assets";
import type { Artefact } from "../core/data/artefacts";
import { orderNote } from "../core/print/orderNote";
import { makeResolveOptions } from "../core/template/resolve";
import { styleOnPaper } from "../state/ourStyle";
import { printBasis, printing } from "../state/printed";
import { useStationery } from "../state/store";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import styles from "./ExportBar.module.css";
import { Preflight, type PreflightChoice } from "./Preflight";
import { reportError } from "@/lib/sentry/report";

/** Two is enough to check size, fit and colour, and wastes nothing. */
const TEST_CARDS = 2;

type Variant = PreflightChoice | "tiles";

const SUFFIX: Record<Variant, string> = {
  tiles: "-tiles",
  all: "",
  first: "-sheet-1",
  test: "-test-cards",
  "duplex-test": "-duplex-test",
};

/** A Blob copy, because pdf-lib reuses the underlying buffer after save(). */
function save(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface ExportBarProps {
  sheetCount: number;
  /**
   * Every blocking problem App knows about — geometry, ink-on-stock contrast and
   * tokens naming a column that does not exist. Computed once, there, so the bar
   * and the warnings list cannot disagree about what is wrong.
   */
  issues: Issue[];
  /** What gets printed: one per guest, one per table, or one for the whole list. */
  artefacts: Artefact[];
  /** Already computed by App for the warnings list; the preflight counts them. */
  warnings: GuestWarning[];
  /**
   * Assets the design references and this device does not have. Export is
   * blocked while any exist: a PDF with a silently blank crest is a wasted sheet
   * of card stock (S-D1.4).
   */
  missing: MissingAsset[];
}

/** The primary action. Everything else on screen exists to make this button correct. */
export function ExportBar({ sheetCount, issues, artefacts, warnings, missing }: ExportBarProps) {
  const {
    card,
    sheet,
    template,
    rows,
    headers,
    rowIds,
    fonts,
    images,
    uploadedIcons,
    pieceId,
    pieceName,
    printOnly,
    skip,
    room,
    assetNames,
    printer,
    service,
    booklet,
    blankPages,
  } = useStationery(
      useShallow((s) => ({
        card: s.card,
        sheet: s.sheet,
        template: s.template,
        rows: s.rows,
        headers: s.headers,
        rowIds: s.rowIds,
        fonts: s.fonts,
        images: s.images,
        uploadedIcons: s.uploadedIcons,
        pieceId: s.pieceId,
        pieceName: s.pieces.find((p) => p.id === s.pieceId)?.name ?? "",
        printOnly: s.printOnly,
        skip: s.skip,
        room: s.room,
        assetNames: s.assetNames,
        printer: s.printers.find((p) => p.id === s.activePrinterId) ?? null,
        service: s.service,
        booklet: s.booklet,
        blankPages: s.blankPages,
      })),
    );
  const [busy, setBusy] = useState(false);
  // The moment after a file has gone to the downloads folder: a tick, drawn once.
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const gone = setTimeout(() => setDone(false), 2600);
    return () => clearTimeout(gone);
  }, [done]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [preflight, setPreflight] = useState(false);

  /** A board or poster at its own size: for a print shop, or tiled at home. */
  const printShop = sheet.page === "FIT";
  /** Folded at home: printed whole, both sides, so it has no test cards and no reprint of a few. */
  const folded = booklet?.output === "home" ? booklet : null;
  const flipEdge = printer?.flipEdge ?? "long";
  const blocked =
    hasErrors(issues) || artefacts.length === 0 || sheetCount === 0 || missing.length > 0;

  /**
   * `"test"` is A6: the first two cards, at true scale, with cut lines on, on
   * one sheet of whatever is already in the printer. It exists so nobody's first
   * print is onto 350gsm — and it goes through exactly the same pipeline, printer
   * correction included, or it would prove nothing.
   */
  /** The registration proof, offered at the moment it is worth most: before the run. */
  async function downloadDuplexTest() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const { duplexTestPdf } = await import("../render/pdf/duplexTestPdf");
      const { dx, dy } = backCorrection(printer);
      const bytes = await duplexTestPdf({
        page: homePaper(sheet),
        orientation: sheet.orientation,
        flipEdge: printer?.flipEdge ?? "long",
        backOffsetXMm: dx,
        backOffsetYMm: dy,
      });
      save(bytes, "stationery-duplex-test.pdf");
      setDone(true);
    } catch (e) {
      reportError(e, "duplex test sheet");
      setError(e instanceof Error ? e.message : "The duplex test sheet could not be built.");
    } finally {
      setBusy(false);
    }
  }

  async function copyOrderNote() {
    setError(null);
    setNote(null);
    try {
      await navigator.clipboard.writeText(orderNote(card, sheet, printing(artefacts, printOnly).length, sheet.duplex && hasBackSide(template)));
      setNote("Order note copied. Paste it in your email to the print shop.");
    } catch (e) {
      reportError(e, "order note");
      setError("The order note could not be copied.");
    }
  }

  async function download(variant: Variant = "all") {
    if (variant === "duplex-test") return downloadDuplexTest();
    // What these cards are printed from, as it is now: the record is measured
    // from this, not from whatever the room is by the time the file is made.
    const basis = printBasis(template, room, styleOnPaper(useStationery.getState(), useKnotworkStore.getState().doc));
    setBusy(true);
    setError(null);
    setDone(false);
    setNote(null);
    try {
      // pdf-lib and its fontkit are most of the bundle and are only needed at
      // this moment, so they load on the first export rather than on page open.
      const { renderPdf } = await import("../render/pdf/renderPdf");
      const test = variant === "test";
      const tiles = variant === "tiles";
      // The same pipeline the CLI runs — see core/job. Nothing about imposition,
      // duplex or the slug lines lives in this component.
      const job = folded
        ? buildJob({
            template,
            card,
            sheet,
            rows,
            headers,
            rowIds,
            resolve: makeResolveOptions(fonts, uploadedIcons, images, assetNames, room, service),
            scale: effectiveScale(printer?.scale),
            booklet: { paper: folded.paper, flipEdge },
          })
        : buildJob({
        template,
        card,
        sheet: test ? { ...sheet, cutLines: true } : sheet,
        rows,
        headers,
        rowIds,
        resolve: makeResolveOptions(fonts, uploadedIcons, images, assetNames, room, service),
        scale: effectiveScale(printer?.scale),
        ...(tiles ? { tile: sheet.tilePaper } : {}),
        ...(sheet.duplex && !tiles
          ? {
              duplex: {
                flipEdge: printer?.flipEdge ?? "long",
                backOffsetXMm: backCorrection(printer).dx,
                backOffsetYMm: backCorrection(printer).dy,
              },
            }
          : {}),
        ...(variant === "all" || tiles ? {} : { pages: { from: 0, to: 0 } }),
        ...(test ? { limit: TEST_CARDS } : {}),
        ...(printOnly ? { only: new Set(printOnly) } : {}),
        skip,
      });

      const { bytes, notSubset } = await renderPdf({
        sheets: job.sheets,
        fonts,
        title: test ? `${pieceName} — test cards` : tiles ? `${pieceName} — tiles` : pieceName,
        scale: effectiveScale(printer?.scale),
        // A test print always carries the slug: it is the run where knowing the
        // applied scale and seeing a printed rule is worth most.
        // A tile always carries its label: it says which tile it is and how it goes together.
        ...(sheet.slugLine || test || tiles
          ? { slug: { texts: job.slugTexts, ruleMm: job.slugRuleMm } }
          : {}),
      });
      // A face that would not subset makes for a much larger file. The export
      // still succeeded, so this is a note, not an error.
      setNote(
        notSubset.length > 0
          ? `${notSubset.join(", ")} could not be reduced, so the PDF is larger than usual.`
          : null,
      );
      save(bytes, `${fileNameFor(pieceName)}${SUFFIX[variant]}.pdf`);
      setDone(true);
      // The whole run, or the chosen few, went to paper: changes are measured from here.
      if (variant === "all" || tiles) {
        useStationery.getState().notePrinted(pieceId, printing(artefacts, printOnly), printOnly !== null, basis);
      }
    } catch (e) {
      reportError(e, "stationery PDF");
      setError(e instanceof Error ? e.message : "The PDF could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-tour="placecards.export" className={styles.bar}>
      {preflight && (
        <Preflight
          sheetCount={sheetCount}
          artefacts={printing(artefacts, printOnly)}
          issues={issues}
          warnings={warnings}
          missing={missing}
          onCancel={() => setPreflight(false)}
          onChoose={(choice) => {
            setPreflight(false);
            void download(choice);
          }}
        />
      )}

      <button
        type="button"
        className={styles.primary}
        disabled={blocked || busy}
        // A booklet's pages are checked page by page on screen; the preflight's sheets are cards'.
        onClick={() => (booklet ? void download("all") : setPreflight(true))}
      >
        {busy ? <PrinterIcon /> : done ? <DoneTick /> : null}
        {busy ? "Generating…" : folded ? "Download booklet PDF" : printShop ? "Download print-shop PDF" : "Download print-ready PDF"}
      </button>
      {booklet ? null : printShop ? (
        <>
        <button type="button" className={styles.secondary} disabled={blocked} onClick={() => void copyOrderNote()}>
          Copy order note
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={blocked || busy}
          title="The same, cut into pieces of ordinary paper to trim and lay over one another."
          onClick={() => void download("tiles")}
        >
          Tile it onto {sheet.tilePaper === "LETTER" ? "Letter" : sheet.tilePaper}
        </button>
        </>
      ) : (
        <button
          type="button"
          className={styles.secondary}
          disabled={blocked || busy}
          title="The first two cards on one sheet, at true scale, with cut lines — print this on plain paper first."
          onClick={() => void download("test")}
        >
          Two test cards
        </button>
      )}
      <span className={styles.meta}>
        {missingLabel(missing, assetNames) ??
          (booklet &&
            (folded
              ? `${artefacts.length} pages${blankPages > 0 ? ` (${blankPages} blank, to fold)` : ""} on ${sheetCount / 2} ${sheetCount === 2 ? "sheet" : "sheets"} of ${folded.paper === "LETTER" ? "Letter" : folded.paper} — print both sides, turning over on the ${flipEdge} edge, then fold`
              : `${artefacts.length} pages, one to a page, with crop marks for the print shop`)) ??
          (artefacts.length === 0
            ? "No guests yet — add them in Seating or Guests"
            : printOnly
              ? `Just ${printing(artefacts, printOnly).length} of ${artefacts.length} ${artefacts.length === 1 ? "card" : "cards"} · ${sheetCount} ${sheetCount === 1 ? "sheet" : "sheets"}`
              : `${artefacts.length} ${artefacts.length === 1 ? "card" : "cards"} · ${sheetCount} ${sheetCount === 1 ? "sheet" : "sheets"}`)}
      </span>
      {printer && isNotableDrift(printer.scale) && (
        <span className={styles.note}>
          {printer.name}: printing {describeScale(printer.scale)}.
        </span>
      )}
      {error && <span className={styles.error}>{error}</span>}
      {note && <span className={styles.note}>{note}</span>}
    </div>
  );
}

/** Names the files to find, rather than "export is unavailable". */
function missingLabel(
  missing: MissingAsset[],
  assetNames: Record<string, string>,
): string | null {
  if (missing.length === 0) return null;
  const names = missing.map((asset) => assetNames[asset.id] ?? asset.id);
  return `Blocked: ${names.join(", ")} ${names.length === 1 ? "is" : "are"} missing from this device.`;
}

/** "Table numbers" saves as table-numbers.pdf. */
function fileNameFor(pieceName: string): string {
  return pieceName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "stationery";
}

/** A printer, with a sheet sliding out while the file is made. */
function PrinterIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="mr-2 inline-block align-[-3px]">
      <rect x="7" y="3" width="10" height="9" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3" y="9" width="18" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="7" y="13" width="10" height="8" rx="1" fill="currentColor" className="paper-out" />
    </svg>
  );
}

function DoneTick() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="mr-2 inline-block align-[-3px]">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" className="animate-tick-draw motion-reduce:animate-none" />
    </svg>
  );
}
