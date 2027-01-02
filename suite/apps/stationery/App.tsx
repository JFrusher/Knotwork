"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useShallow } from "zustand/react/shallow";
import styles from "./App.module.css";
import { validateGeometry } from "./core/geometry/validate";
import { analyseArtefacts, paginate, sheetCountFor } from "./core/imposition/paginate";
import { artefactsOf } from "./core/data/parts";
import { onThisPage, PAGE_ROLE_COLUMN } from "./core/data/booklet";
import { buildJob } from "./core/job";
import { hasBackSide, templateForSide } from "./core/imposition/duplex";
import { templateForRow } from "./core/template/overrides";
import { placeChairs } from "./core/template/room";
import { PAPER_WHITE, contrastIssues } from "./core/print/contrast";
import { missingAssets } from "./core/template/assets";
import { overflowIssues } from "./core/template/overflow";
import { unboundTokens } from "./core/template/rebind";
import { makeResolveOptions } from "./core/template/resolve";
import { CardCanvas, MAX_VIEW_ZOOM } from "./render/svg/CardCanvas";
import { SheetPreview } from "./render/svg/SheetPreview";
import { loadImages, toSource } from "./state/imageStore";
import { loadPrinters } from "./state/printerStore";
import { loadEveryFont } from "./state/fontLoader";
import { designOf } from "./state/design";
import { writeDesign } from "./state/sliceBridge";
import { canOpenPiece, pieceFor, useStationery } from "./state/store";
import { useKeyboard } from "./state/useKeyboard";
import { SETTLE_MS, useSettled } from "./state/useSettled";
import { Announcer } from "./ui/Announcer";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ExportBar } from "./ui/ExportBar";
import { MissingAssets } from "./ui/MissingAssets";
import { Pagination } from "./ui/Pagination";
import { PersistenceBar } from "./ui/PersistenceBar";
import { PiecesBar } from "./ui/PiecesBar";
import { RowsDrawer } from "./ui/RowsDrawer";
import { printing } from "./state/printed";
import { SincePrinted } from "./ui/SincePrinted";
import { BookletPages } from "./ui/BookletPages";
import { Sidebar } from "./ui/Sidebar";
import { WarningsList } from "./ui/WarningsList";
import { reportError } from "@/lib/sentry/report";

const PLACEHOLDER_ROW = { "": "" };

export function App() {
  const [ready, setReady] = useState(false);
  // Place cards keep no history of their own: every design edit is on the
  // wedding's, which the header's undo drives. The stack is shared, so saying
  // what the next undo takes back is what makes it safe.
  // A save the browser refused, whichever slice it was: the design is in it.
  const saveError = useKnotworkStore((s) => s.saveError);
  useKeyboard();

  // App genuinely needs most of the design to draw the card, but it selects
  // explicitly so it re-renders on state it actually uses and no more. The
  // sidebar is memoised separately and does not re-render with App.
  const {
    card,
    sheet,
    template,
    rows,
    rowIds,
    headers,
    room,
    fonts,
    images,
    uploadedIcons,
    assetNames,
    page,
    selectedId,
    cropId,
    snapEnabled,
    sheetCollapsed,
    previewGuestIndex,
    editingSide,
    printers,
    activePrinterId,
    designProblem,
    printed,
    printOnly,
    skip,
    service,
    booklet,
  } = useStationery(
    useShallow((s) => ({
      card: s.card,
      sheet: s.sheet,
      template: s.template,
      rows: s.rows,
      rowIds: s.rowIds,
      headers: s.headers,
      room: s.room,
      fonts: s.fonts,
      images: s.images,
      uploadedIcons: s.uploadedIcons,
      assetNames: s.assetNames,
      page: s.page,
      selectedId: s.selectedId,
      cropId: s.cropId,
      snapEnabled: s.snapEnabled,
      sheetCollapsed: s.sheetCollapsed,
      printOnly: s.printOnly,
      skip: s.skip,
      previewGuestIndex: s.previewGuestIndex,
      editingSide: s.editingSide,
      printers: s.printers,
      activePrinterId: s.activePrinterId,
      designProblem: s.designProblem,
      printed: s.printed,
      service: s.service,
      booklet: s.booklet,
    })),
  );

  // Actions never change identity in zustand, so they are read once.
  const {
    select,
    setElementBox,
    setElementCrop,
    setCropId,
    setPage,
    setPreviewGuestIndex,
    toggleSheetCollapsed,
  } = useStationery.getState();

  // How much bigger than "fits the pane" the card is drawn. View state, not
  // design: it belongs to this window and is not worth persisting.
  const [zoom, setZoom] = useState(1);

  // Load fonts, images and printers once, before the first render of the
  // canvas. The design needs no loading: it is the wedding's, already here.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { fonts: loaded, labels, uploadedIds } = await loadEveryFont();
      const storedImages = await loadImages();
      const { printers, activeId } = await loadPrinters();
      if (cancelled) return;

      useStationery.getState().setPrinters(printers, activeId);

      useStationery.getState().setImages(
        new Map(storedImages.map((i) => [i.id, toSource(i)])),
        Object.fromEntries(storedImages.map((i) => [i.id, i.name])),
      );

      useStationery.getState().setFonts(loaded, labels, uploadedIds);
      setReady(true);
    })().catch((cause: unknown) => {
      reportError(cause, "loading fonts, images and printers");
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sent here for one piece — Seating's Print does this — open it, making it
  // from its design if the wedding has none yet. Asked again on a reload, it is
  // only opened: the piece exists by then.
  const params = useSearchParams();
  const wanted = params.get("piece");
  // Seating says which sitting it is showing; empty is the first.
  const sitting = params.get("sitting");
  useEffect(() => {
    // A link to a piece since removed opens the stationery as it is.
    if (!ready || !wanted) return;
    const id = pieceFor(wanted);
    if (!canOpenPiece(id)) return;
    useStationery.getState().openPiece(id);
    if (sitting === null) return;
    if ((useStationery.getState().sitting ?? "") !== sitting) useStationery.getState().setSitting(sitting || null);
    // Said once: a choice made here afterwards outlasts a reload.
    const url = new URL(window.location.href);
    url.searchParams.delete("sitting");
    window.history.replaceState(null, "", url);
  }, [ready, wanted, sitting]);

  // Esc leaves crop mode, the way it leaves every other transient mode.
  useEffect(() => {
    if (!cropId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCropId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cropId, setCropId]);

  const resolveOptions = useMemo(
    () => makeResolveOptions(fonts, uploadedIcons, images, assetNames, room, service),
    [fonts, uploadedIcons, images, assetNames, room, service],
  );

  // Rows become artefacts once, here. Everything downstream counts artefacts:
  // 150 guests is 150 place cards, or 19 table menus, or one run-sheet.
  const artefacts = useMemo(
    () => artefactsOf(template, rows, headers, rowIds),
    [template, rows, headers, rowIds],
  );

  const previewArtefact = artefacts[previewGuestIndex] ?? artefacts[0] ?? null;
  const previewRow = previewArtefact?.row ?? PLACEHOLDER_ROW;

  // The card editor shows one side at a time. Sheet preview stays front-only:
  // the back sheet is a print artefact, and its mirroring is proven by the
  // duplex test sheet rather than by a preview nobody can hold up to a window.
  const editableTemplate = useMemo(() => {
    // The editor shows the card as it will actually print: one side, with this
    // row's own overrides applied. Editing against anything else would mean the
    // preview and the sheet disagree, which is the one thing Stationery must not do.
    const sided = booklet
      ? { ...template, elements: template.elements.filter((el) => onThisPage(el, previewRow)) }
      : hasBackSide(template)
        ? templateForSide(template, editingSide)
        : template;
    const own = previewArtefact ? templateForRow(sided, previewArtefact.rowId) : sided;
    // A box that follows a chair is grabbed where it prints on this card.
    return placeChairs(own, room, previewRow);
  }, [template, booklet, editingSide, previewArtefact, room, previewRow]);

  // Row-independent, so this gates export without resolving a single card.
  const missing = useMemo(
    () => missingAssets(template, (id) => images.has(id), (id) => fonts.has(id)),
    [template, images, fonts],
  );

  // The sheet and the "these names do not fit" pass resolve every guest's card
  // (~150ms for 150 guests), so they wait for a drag to pause or end instead of
  // running per frame. The card being dragged stays live.
  const deferredTemplate = useSettled(template, SETTLE_MS);
  const deferredCard = useSettled(card, SETTLE_MS);
  const deferredArtefacts = useSettled(artefacts, SETTLE_MS);

  // The sheets show what will print: just the chosen few, when only a few are.
  const onPaper = useMemo(() => printing(deferredArtefacts, printOnly), [deferredArtefacts, printOnly]);

  // A booklet printed at home is folded: each side of a sheet carries two of its pages.
  const foldedSides = useMemo(
    () =>
      booklet?.output === "home" && !sheetCollapsed
        ? buildJob({ template: deferredTemplate, card: deferredCard, sheet, rows, headers, rowIds, resolve: resolveOptions, booklet: { paper: booklet.paper, flipEdge: "short" } }).sheets
        : null,
    [booklet, sheetCollapsed, deferredTemplate, deferredCard, sheet, rows, headers, rowIds, resolveOptions],
  );

  // How many sheets the job needs, without building any of them.
  const sheetCount = useMemo(
    () => (booklet?.output === "home" ? onPaper.length / 2 : sheetCountFor(onPaper.length, deferredCard, sheet, skip)),
    [booklet, onPaper.length, deferredCard, sheet, skip],
  );
  const pageIndex = Math.min(page, Math.max(0, sheetCount - 1));

  // Only the sheet on screen is imposed. Building all nineteen on every drag
  // frame is what put the editor under 60fps.
  const currentSheet = useMemo(() => {
    // A collapsed pane imposes nothing. On a big job that is the difference
    // between a keystroke costing one card and costing a whole sheet.
    if (sheetCollapsed) return undefined;
    if (foldedSides) return foldedSides[pageIndex];
    const range = { from: pageIndex, to: pageIndex };
    const front = templateForSide(deferredTemplate, "front");
    return paginate(front, onPaper, deferredCard, sheet, resolveOptions, { pages: range, skip }).sheets[0];
  }, [deferredTemplate, onPaper, deferredCard, sheet, skip, resolveOptions, pageIndex, sheetCollapsed, foldedSides]);

  const analysis = useMemo(
    () => analyseArtefacts(deferredTemplate, deferredArtefacts, deferredCard, resolveOptions),
    [deferredTemplate, deferredArtefacts, deferredCard, resolveOptions],
  );
  const warnings = analysis.warnings;

  const printer = printers.find((p) => p.id === activePrinterId) ?? null;
  const geometryIssues = useMemo(
    () =>
      validateGeometry(card, sheet, {
        ...(printer?.name ? { printerName: printer.name } : {}),
        ...(printer?.unprintableMarginMm === undefined
          ? {}
          : { unprintableMarginMm: printer.unprintableMarginMm }),
      }),
    [card, sheet, printer],
  );

  // Two more checks that belong beside the geometry ones: ink the stock will
  // swallow (E4), and tokens naming a column this CSV does not have (E5).
  const issues = useMemo(() => {
    const stock = template.backgroundHex ?? PAPER_WHITE;
    const contrast = contrastIssues(template.elements, stock).map((issue) => ({
      id: `contrast-${issue.elementId}`,
      severity: (issue.verdict === "poor" ? "error" : "warning") as "error" | "warning",
      message: `${issue.inkHex} on ${stock} is ${issue.ratio} — ${
        issue.verdict === "poor"
          ? "too close to the stock to read across a table."
          : "marginal on this stock in poor light."
      }`,
    }));
    // Advisory: artwork can be run off the edge on purpose. Finding out from
    // the cut sheet is what this exists to prevent.
    const overflow = overflowIssues(template.elements, card).map((issue) => ({
      id: `overflow-${issue.elementId}-${issue.kind}`,
      severity: "warning" as const,
      message: issue.detail,
    }));
    const unbound = unboundTokens(template, headers).map((token) => ({
      id: `unbound-${token}`,
      severity: "error" as const,
      message: `Nothing in this CSV is called "${token}", so it will print as a gap. Rename the column or edit the element.`,
    }));
    return [...geometryIssues, ...contrast, ...overflow, ...unbound];
  }, [geometryIssues, template, headers, card]);

  if (!ready) return <p className={styles.status}>Loading fonts…</p>;

  return (
    <div className={styles.app}>
      <ToolUndo />

      <Announcer />
      <Sidebar />

      <div className={styles.main}>
        <PiecesBar />
        {saveError && (
          <PersistenceBar
            reason={saveError}
            onRetry={() => writeDesign(designOf(useStationery.getState()), useStationery.getState().pieceId, { silent: true })}
          />
        )}

        {designProblem && <p className={styles.notice}>{designProblem}</p>}
        <SincePrinted
          printed={printed}
          artefacts={artefacts}
          className={styles.notice}
          actionClassName={styles.noticeAction}
        />

        <div className={sheetCollapsed ? `${styles.workspace} ${styles.workspaceWide}` : styles.workspace}>
          <section data-tour="placecards.canvas" className={styles.pane} aria-label={booklet ? "Page" : "Card"}>
            <h2 className={styles.paneTitle}>
              {booklet ? (
                <BookletPages role={previewRow[PAGE_ROLE_COLUMN] ?? ""} count={artefacts.length} onOpen={setPreviewGuestIndex} />
              ) : (
                `Card${hasBackSide(template) ? ` — ${editingSide}` : ""}`
              )}
              {artefacts.length > 0 && (
                <span className={styles.paneMeta}>
                  {/* Scope decides what "one of these" means: a guest, a table, the lot. */}
                  {previewArtefact?.label} — {previewGuestIndex + 1} of {artefacts.length}
                </span>
              )}
              {cropId && <span className={styles.cropBadge}>Cropping — drag the artwork, Esc to finish</span>}
              <span className={styles.paneTools}>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, z / 1.25))}
                  disabled={zoom <= 1}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span className={styles.zoomValue}>{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(MAX_VIEW_ZOOM, z * 1.25))}
                  disabled={zoom >= MAX_VIEW_ZOOM}
                  aria-label="Zoom in"
                >
                  +
                </button>
                <button type="button" onClick={() => setZoom(1)} disabled={zoom === 1}>
                  Fit
                </button>
              </span>
            </h2>
            <div className={styles.paneBody}>
              <CardCanvas
                card={card}
                template={editableTemplate}
                row={previewRow}
                rows={previewArtefact?.rows ?? [previewRow]}
                fonts={fonts}
                resolveOptions={resolveOptions}
                selectedId={selectedId}
                snapEnabled={snapEnabled}
                cropId={cropId}
                zoom={zoom}
                onSelect={select}
                onChange={setElementBox}
                onCrop={setElementCrop}
                onZoomChange={setZoom}
                onRequestCrop={setCropId}
              />
            </div>
            <Pagination
              index={previewGuestIndex}
              count={artefacts.length}
              onChange={setPreviewGuestIndex}
              noun={booklet ? { one: "Page", many: "Pages" } : { one: "Card", many: "Cards" }}
            />
          </section>

          {sheetCollapsed ? (
            <section className={styles.strip} aria-label="Sheet">
              <button
                type="button"
                className={styles.stripButton}
                onClick={toggleSheetCollapsed}
                aria-expanded={false}
              >
                Sheet
              </button>
            </section>
          ) : (
            <section className={styles.pane} aria-label="Sheet">
              <h2 className={styles.paneTitle}>
                Sheet
                <span className={styles.paneTools}>
                  <button type="button" onClick={toggleSheetCollapsed} aria-expanded>
                    Hide
                  </button>
                </span>
              </h2>
              <div className={styles.paneBody}>
                {currentSheet ? (
                  <SheetPreview sheet={currentSheet} fonts={fonts} className={styles.sheet} />
                ) : artefacts.length === 0 && !booklet ? (
                  <div className={styles.emptyState}>
                    <h3>No guests yet</h3>
                    <p>Place cards are made from your guest list, and the sheet fills in as soon as it has names.</p>
                    <div className={styles.emptyActions}>
                      <Link href="/guests" className={styles.emptyPrimary}>
                        Add guests
                      </Link>
                      <Link href="/seating" className={styles.emptyLink}>
                        Open Seating
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className={styles.empty}>Nothing to impose yet.</p>
                )}
              </div>
              <Pagination
                index={pageIndex}
                count={sheetCount}
                onChange={setPage}
                noun={booklet?.output === "home" ? { one: "Side", many: "Sides" } : { one: "Sheet", many: "Sheets" }}
              />
            </section>
          )}
        </div>

        <RowsDrawer
          artefacts={deferredArtefacts}
          template={deferredTemplate}
          headroom={analysis.headroom}
          selectedIndex={previewGuestIndex}
          onSelect={setPreviewGuestIndex}
        />
        <MissingAssets missing={missing} />
        <WarningsList issues={issues} warnings={warnings} artefacts={artefacts} />
        <ExportBar
          sheetCount={sheetCount}
          issues={issues}
          artefacts={artefacts}
          warnings={warnings}
          missing={missing}
        />
      </div>
    </div>
  );
}
