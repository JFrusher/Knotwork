import { printCard } from "./geometry/pageLayout";
import { artefactsOf } from "./data/parts";
import type { GuestRow } from "./data/rows";
import {
  hasBackSide,
  interleave,
  mirrorAxisFor,
  mirrorSheet,
  offsetSheet,
  templateForSide,
  type FlipEdge,
} from "./imposition/duplex";
import { paginate, type GuestWarning } from "./imposition/paginate";
import { tileSheets } from "./imposition/tile";
import { bookletSheet, rotateSheet180 } from "./imposition/booklet";
import { bookletOrder } from "./data/booklet";
import { effectiveScale } from "./print/printerProfile";
import { SLUG_RULE_MM, buildFingerprint, slugText } from "./print/slug";
import type { ResolveOptions } from "./template/bindings";
import type { CardSpec, PaperName, Sheet, SheetSpec, Template } from "./types";

/**
 * One job, from data to sheets.
 *
 * The whole pipeline in one pure function so the browser and the CLI cannot
 * drift: rows become artefacts, artefacts become sheets, duplex backs are
 * mirrored and corrected, and the slug lines are composed. Everything that used
 * to live in the export bar's handler is here, and the export bar now calls it.
 *
 * Deliberately knows nothing about PDFs, files or the store.
 */
interface JobInput {
  template: Template;
  card: CardSpec;
  sheet: SheetSpec;
  rows: GuestRow[];
  headers: string[];
  rowIds?: string[];
  resolve: ResolveOptions;
  /** Printer calibration, 1 when uncalibrated. */
  scale?: number;
  duplex?: { flipEdge: FlipEdge; backOffsetXMm?: number; backOffsetYMm?: number };
  /** Build only this page range of the FRONT sheets. */
  pages?: { from: number; to: number };
  /** Positions already used on the first sheet of labels. */
  skip?: number;
  /** Limit to the first N artefacts — the two-test-cards path. */
  limit?: number;
  /** Only the artefacts with these keys — a reprint of a few. */
  only?: ReadonlySet<string>;
  /**
   * Cut each sheet into tiles of this paper, for a board printed at home. One
   * sided: a board has no back.
   */
  tile?: PaperName;
  /**
   * Fold the pages into a booklet: two to a side of `paper`, in folding order,
   * printed both sides. The printer's flip edge decides whether the backs turn.
   */
  booklet?: { paper: PaperName; flipEdge: FlipEdge };
}

interface JobResult {
  sheets: Sheet[];
  warnings: GuestWarning[];
  artefactCount: number;
  /** One line per sheet, in sheet order. The caller decides whether to draw them. */
  slugTexts: string[];
  slugRuleMm: number;
  buildHash: string;
}

export function buildJob(input: JobInput): JobResult {
  const all = artefactsOf(input.template, input.rows, input.headers, input.rowIds);
  const chosen = input.only ? all.filter((artefact) => input.only!.has(artefact.key)) : all;
  const artefacts = input.limit === undefined ? chosen : chosen.slice(0, input.limit);
  const pageRange = { ...(input.pages ? { pages: input.pages } : {}), ...(input.skip ? { skip: input.skip } : {}) };
  const scale = effectiveScale(input.scale);

  const front = paginate(
    templateForSide(input.template, "front"),
    artefacts,
    input.card,
    input.sheet,
    input.resolve,
    pageRange,
  );

  const buildHash = buildFingerprint({
    card: input.card,
    sheet: input.sheet,
    template: input.template,
    rowCount: artefacts.length,
    scale,
  });

  if (input.booklet) {
    if (input.only || input.limit !== undefined) throw new Error("A booklet is printed whole: its pages share sheets.");
    const imposed = bookletOrder(artefacts.length).map((index) => artefacts[index]!);
    const { flipEdge, paper } = input.booklet;
    // Bleed would run across the fold onto the facing page: a home booklet has none.
    const card = { ...input.card, bleedMm: 0 };
    const sides = paginate(input.template, imposed, card, bookletSheet(card, input.sheet, paper), input.resolve).sheets;
    // On a landscape sheet a short-edge flip keeps the backs upright; a long-edge one turns them over.
    const sheets = sides.map((side, index) => (index % 2 === 1 && flipEdge === "long" ? rotateSheet180(side) : side));
    return { sheets, warnings: front.warnings, artefactCount: artefacts.length, slugTexts: [], slugRuleMm: SLUG_RULE_MM, buildHash };
  }

  if (input.tile) {
    if (input.duplex) throw new Error("A board tiled at home is printed one side only.");
    const tiled = tileSheets(front.sheets, input.tile);
    return {
      sheets: tiled.sheets,
      warnings: front.warnings,
      artefactCount: artefacts.length,
      // The tile's label goes where the slug would: it is what a tile needs to say.
      slugTexts: tiled.labels,
      slugRuleMm: SLUG_RULE_MM,
      buildHash,
    };
  }

  let sheets = front.sheets;
  const wantsDuplex = input.sheet.duplex && hasBackSide(input.template) && input.duplex;
  if (wantsDuplex && input.duplex) {
    const axis = mirrorAxisFor(
      input.duplex.flipEdge,
      front.sheets[0]?.pageWidthMm ?? 0,
      front.sheets[0]?.pageHeightMm ?? 0,
    );
    const backs = paginate(
      templateForSide(input.template, "back"),
      artefacts,
      input.card,
      input.sheet,
      input.resolve,
      pageRange,
    ).sheets.map((s) =>
      offsetSheet(
        mirrorSheet(s, axis),
        input.duplex?.backOffsetXMm ?? 0,
        input.duplex?.backOffsetYMm ?? 0,
      ),
    );
    sheets = interleave(front.sheets, backs);
  }

  const slugTexts: string[] = [];
  for (const s of sheets) {
    slugTexts[s.index] = slugText({
      card: printCard(input.card, input.sheet),
      sheet: input.sheet,
      rowCount: artefacts.length,
      scale,
      buildHash,
      sheetIndex: s.index,
      sheetCount: sheets.length,
    });
  }

  return {
    sheets,
    warnings: front.warnings,
    artefactCount: artefacts.length,
    slugTexts,
    slugRuleMm: SLUG_RULE_MM,
    buildHash,
  };
}
