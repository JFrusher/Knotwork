"use client";

import { SettingsButton } from "./SettingsButton";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Plus, Search } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { shownTools } from "@/lib/model/toolbox";
import { GUESTS, TOOLBOX_HREF } from "@/lib/tools";
import { AccountStatus } from "./AccountStatus";
import { WeddingMenu } from "./WeddingMenu";
import { HowThisWorks } from "./TourButtons";
import { ChromeSlot } from "./chrome";
import { DataButton } from "./DataButton";
import { WhoIsHere } from "./WhoIsHere";
import { ToSend } from "./ToSend";
import { Offline } from "./Offline";
import { useGuestImport } from "./guestImportPanel";
import { useSyncPanel } from "./syncPanel";
import { usePalette } from "./CommandPalette";

const GuestImport = dynamic(() => import("./GuestImport").then((m) => m.GuestImport), {
  ssr: false,
});
const SyncHistory = dynamic(() => import("./SyncHistory").then((m) => m.SyncHistory), {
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
  const router = useRouter();
  useEffect(() => {
    if (choosing) router.push("/settings?tab=account");
  }, [choosing, router]);
  // Ctrl/⌘ Shift . opens the toolbox. Not Alt-letter or Ctrl-Shift-letter: browsers keep those.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.code === "Period") {
        event.preventDefault();
        router.push(TOOLBOX_HREF);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-charcoal/10 bg-parchment/95 backdrop-blur">
        {/* As tall as it needs on a phone, where its buttons may wrap. The tools read --shell-header-h only from 1024px up, so
            none of them depends on it there. */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:h-[var(--shell-header-h)] sm:flex-nowrap sm:py-0 xl:gap-3">
          <WeddingMenu />

          {/* Tabs where there is room, scrolling if they must; the list beside
              them names every tool at any width, and is all a phone shows. */}
          <nav aria-label="Tools" className="flex min-w-0 items-center gap-1">
            <div className="hidden min-w-0 items-center gap-1 overflow-x-auto sm:flex">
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
              <Link
                href={TOOLBOX_HREF}
                aria-label="Add or remove tools"
                title="Add or remove tools"
                className="flex shrink-0 items-center rounded px-2 py-1.5 text-slate transition hover:bg-stone/60 hover:text-charcoal"
              >
                <Plus size={16} aria-hidden />
              </Link>
            </div>
            <Popover
              align="screen"
              label={
                <>
                  <span className="max-w-24 truncate sm:hidden">{[GUESTS, ...tools].find((tool) => tool.href === pathname)?.name ?? "Tools"}</span>
                  <span className="sr-only">All tools</span>
                  <ChevronDown size={15} aria-hidden />
                </>
              }
              buttonClassName="flex shrink-0 items-center gap-1 rounded px-2 py-1.5 text-sm text-slate transition hover:bg-stone/60 hover:text-charcoal"
            >
              <ul>
                {[GUESTS, ...tools, { href: TOOLBOX_HREF, name: "Add or remove tools", icon: Plus }].map((tool) => (
                  <li key={tool.href}>
                    <Link
                      href={tool.href}
                      aria-current={pathname === tool.href ? "page" : undefined}
                      className="flex items-center gap-2 rounded px-2.5 py-2 text-sm text-slate hover:bg-stone hover:text-charcoal aria-[current]:bg-stone aria-[current]:text-charcoal"
                    >
                      <tool.icon size={15} aria-hidden />
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </Popover>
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
          <div className="flex shrink-0 items-center">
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
          <DataButton onOpen={conflict ? showSync : () => router.push("/settings?tab=account")} />

          <SettingsButton />
          <HowThisWorks />
          <AccountStatus />
        </div>
        <Offline />
      </header>

      {importEverOpened ? <GuestImport /> : null}
      {syncEverOpened ? <SyncHistory open={syncOpen} onClose={hideSync} /> : null}
      {paletteEverOpened ? <CommandPalette /> : null}
    </>
  );
}
