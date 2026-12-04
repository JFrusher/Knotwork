"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { shownTools } from "@/lib/model/toolbox";
import { GUESTS } from "@/lib/tools";
import { AccountStatus } from "./AccountStatus";
import { WeddingMenu } from "./WeddingMenu";
import { HowThisWorks } from "./TourButtons";
import { ChromeSlot } from "./chrome";
import { DataButton } from "./DataButton";
import { WhoIsHere } from "./WhoIsHere";
import { ToSend } from "./ToSend";
import { useDataPanel } from "./dataPanel";
import { useGuestImport } from "./guestImportPanel";
import { useSyncPanel } from "./syncPanel";
import { useToolsPanel } from "./toolsPanel";
import { usePalette } from "./CommandPalette";

const DataManager = dynamic(() => import("./DataManager").then((m) => m.DataManager), {
  ssr: false,
});
const GuestImport = dynamic(() => import("./GuestImport").then((m) => m.GuestImport), {
  ssr: false,
});
const SyncHistory = dynamic(() => import("./SyncHistory").then((m) => m.SyncHistory), {
  ssr: false,
});
const ToolsPanel = dynamic(() => import("./ToolsPanel").then((m) => m.ToolsPanel), {
  ssr: false,
});
const CommandPalette = dynamic(() => import("./CommandPalette").then((m) => m.CommandPalette), {
  ssr: false,
});

/**
 * The one header, on every page.
 *
 * One row, which has to hold the tool's own controls at 1024px, the narrowest
 * width the tools support: Timeline's zoom, Fit day and Present once scrolled
 * out of sight inside it there. So below 1280px the tabs are icons (named for
 * a screen reader and on hover) and the gaps close up. The guest count that
 * used to sit here went for the same room: the front page now says what the
 * tools share, area by area.
 */
export function Header() {
  const dataOpen = useDataPanel((s) => s.open);
  const showData = useDataPanel((s) => s.show);
  const hideData = useDataPanel((s) => s.hide);
  // DataManager's chunk (CSV and guest-import parsing, the guest link panel)
  // is dynamically imported — keep it out of the tree entirely until the user
  // has opened it once, so the chunk isn't fetched on every route's first
  // render. Once opened, its dialog element stays mounted and is opened and
  // closed in place.
  const [dataEverOpened, setDataEverOpened] = useState(false);
  if (dataOpen && !dataEverOpened) setDataEverOpened(true);
  // The importer, loaded the same way: only once somebody has asked for it.
  const importOpen = useGuestImport((s) => s.open);
  const [importEverOpened, setImportEverOpened] = useState(false);
  if (importOpen && !importEverOpened) setImportEverOpened(true);
  // Sync & history, loaded the same way; `?panel=sync` opens it on arrival.
  const syncOpen = useSyncPanel((s) => s.open);
  const showSync = useSyncPanel((s) => s.show);
  const hideSync = useSyncPanel((s) => s.hide);
  const [syncEverOpened, setSyncEverOpened] = useState(false);
  if (syncOpen && !syncEverOpened) setSyncEverOpened(true);
  useEffect(() => useSyncPanel.getState().fromAddress(), []);
  // Tools, adding and removing them, loaded the same way; `?panel=tools` opens it.
  const toolsOpen = useToolsPanel((s) => s.open);
  const showTools = useToolsPanel((s) => s.show);
  const hideTools = useToolsPanel((s) => s.hide);
  const [toolsEverOpened, setToolsEverOpened] = useState(false);
  if (toolsOpen && !toolsEverOpened) setToolsEverOpened(true);
  useEffect(() => useToolsPanel.getState().fromAddress(), []);
  // The guest list, then the wedding's own choice of tools, the same for
  // everyone planning it.
  const tools = useKnotworkStore((s) => shownTools(s.doc));
  // The palette: its button, and Ctrl/⌘ K from anywhere.
  const paletteOpen = usePalette((s) => s.open);
  const showPalette = usePalette((s) => s.show);
  const [paletteEverOpened, setPaletteEverOpened] = useState(false);
  if (paletteOpen && !paletteEverOpened) setPaletteEverOpened(true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        usePalette.getState().show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // A conflict is settled there, so the button that says so opens it.
  const conflict = useKnotworkStore((s) => s.cloudStatus === "conflict");
  // The one question that stops sync opens the panel that asks it.
  const choosing = useKnotworkStore((s) => s.cloudStatus === "choosing");
  useEffect(() => {
    if (choosing) showData();
  }, [choosing, showData]);
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-charcoal/10 bg-parchment/95 backdrop-blur">
        {/* As tall as it needs on a phone: the tabs wrap onto rows of their own
            there. The tools read --shell-header-h only from 1024px up, so
            none of them depends on it there. */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:h-[var(--shell-header-h)] sm:flex-nowrap sm:py-0 xl:gap-3">
          <WeddingMenu />

          {/* Scrolls within the header on a narrow screen, rather than making
              the whole page wider than it and pushing Data off the edge. On a
              phone the tabs wrap below instead: sharing the row, they had 94px
              of 390 and showed two and a half tabs, with nothing to say there
              were more. */}
          <nav aria-label="Tools" className="order-last flex w-full min-w-0 flex-wrap items-center gap-1 sm:order-none sm:w-auto sm:flex-nowrap sm:overflow-x-auto">
            {[GUESTS, ...tools].map((tool) => {
              const active = pathname === tool.href;
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  aria-label={tool.name}
                  title={tool.name}
                  aria-current={active ? "page" : undefined}
                  className={`${tool.tokens} flex shrink-0 items-center rounded-t border-b-2 px-2.5 py-1.5 text-sm whitespace-nowrap transition ${
                    active
                      ? "border-[var(--accent-bright)] bg-stone text-charcoal"
                      : "border-transparent text-slate hover:bg-stone/60 hover:text-charcoal"
                  }`}
                >
                  <tool.icon size={16} aria-hidden className="xl:hidden" />
                  <span className="hidden xl:inline">{tool.name}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={showTools}
              aria-label="Add or remove tools"
              title="Add or remove tools"
              className="flex shrink-0 items-center rounded px-2 py-1.5 text-slate transition hover:bg-stone/60 hover:text-charcoal"
            >
              <Plus size={16} aria-hidden />
            </button>
          </nav>

          {/*
            * The tool on screen fills these. Undo belongs to whichever tool you
            * are editing in — it is the only thing that knows what your last
            * change was — and its document controls sit beside it rather than
            * on a second bar of their own.
            *
            * `safe` end alignment: plain `justify-end` pushes overflow out of
            * the start edge, where no scrollbar can reach it, and Timeline's
            * zoom and Present buttons sat there invisible at 1440px.
            *
            * Never narrower than what the tool put here: when the row is short
            * of room, the tabs give way and scroll instead. With every tool
            * added, the tabs took the room at 1024px and four of Timeline's
            * controls sat out of sight — measured, and the header test's case.
            */}
          <div className="flex shrink-0 grow basis-auto items-center justify-end-safe gap-1 [&_button]:whitespace-nowrap [&>*]:shrink-0">
            <ChromeSlot name="tool-actions" />
          </div>
          <div className="hidden shrink-0 items-center sm:flex">
            <ChromeSlot name="tool-undo" />
          </div>

          <button
            type="button"
            onClick={showPalette}
            aria-label="Find anything"
            title="Find anything (Ctrl K)"
            aria-keyshortcuts="Control+K Meta+K"
            className="shrink-0 rounded border border-charcoal/15 p-1.5 text-slate transition hover:border-gold hover:text-charcoal"
          >
            <Search size={15} aria-hidden />
          </button>
          <WhoIsHere />
          <ToSend />
          <DataButton onOpen={conflict ? showSync : showData} />

          <HowThisWorks />
          <AccountStatus />
        </div>
      </header>

      {dataEverOpened ? <DataManager open={dataOpen} onClose={hideData} /> : null}
      {importEverOpened ? <GuestImport /> : null}
      {syncEverOpened ? <SyncHistory open={syncOpen} onClose={hideSync} /> : null}
      {toolsEverOpened ? <ToolsPanel open={toolsOpen} onClose={hideTools} /> : null}
      {paletteEverOpened ? <CommandPalette /> : null}
    </>
  );
}
