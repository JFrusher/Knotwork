"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Link as LinkIcon } from "lucide-react";
import { GUESTS, TOOLS } from "@/lib/tools";
import { TimelinePhone } from "@/components/phone/TimelinePhone";
import { SeatingPhone } from "@/components/phone/SeatingPhone";
import { CeremonyPhone } from "@/components/phone/CeremonyPhone";

/** What a wide tool is on a phone, where it has a phone view: the same wedding, as lists. */
const ON_A_PHONE: Record<string, () => ReactNode> = {
  "/timeline": TimelinePhone,
  "/seating": SeatingPhone,
  "/ceremony": CeremonyPhone,
};

/** Whether a tool can be used on a phone: not wide, or wide with a phone view. */
export const worksOnAPhone = (href: string) => !TOOLS.find((tool) => tool.href === href)?.wide || href in ON_A_PHONE;

/**
 * The narrowest screen the tools are built for: a laptop, a desktop, or a
 * tablet turned on its side.
 */
const MIN_WIDTH_PX = 1024;
const WIDE = `(min-width: ${MIN_WIDTH_PX}px)`;

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isWide = () => window.matchMedia(WIDE).matches;
// A server has no screen. Prerendered as wide, because the gate is the
// exception; the client corrects it on its first render.
const isWideOnServer = () => true;

/** Whether this screen is wide enough for the tools marked `wide`. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, isWide, isWideOnServer);
}

/**
 * For a tool whose detail sits below its list on a phone: each time `key`
 * changes to something, the page scrolls the element behind the returned ref
 * to just under the header (sticky, and as tall as its wrapped tabs there).
 * Does nothing on a wide screen, where the detail is beside the list.
 */
export function useRevealOnPhone<T extends HTMLElement>(key: string | null) {
  const wide = useWideScreen();
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!key || wide || !ref.current) return;
    const header = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    window.scrollTo({ top: ref.current.getBoundingClientRect().top + window.scrollY - header });
  }, [key, wide]);
  return ref;
}

/**
 * One gate in front of the wide tools, rather than a copy inside each.
 *
 * Three tools carried their own, copied from one another: Delegation's told a
 * tablet user to go and open "Cadence", and Stationery named "Plaque" — names
 * nobody using Knotwork has ever seen. The name now comes from the same list
 * the tabs are drawn from, so it cannot disagree with the tab above it.
 *
 * Outside the tool rather than inside it, so a gated tool never mounts: its
 * store, its autosave and its reads of the wedding do not run behind a
 * message saying it is not there.
 */
export function LandscapeGate({ tool: href, children }: { tool?: string; children: ReactNode }) {
  // A calculator page shows a tool at its own address, so it names the tool.
  const here = usePathname();
  const pathname = href ?? here;
  const wide = useWideScreen();

  const tool = TOOLS.find((candidate) => candidate.href === pathname);
  if (!tool) throw new Error(`LandscapeGate wraps the tools only, not ${pathname}.`);
  if (!tool.wide) throw new Error(`LandscapeGate wraps ${pathname}, which lib/tools.ts does not mark wide.`);
  if (wide) {
    return (
      <>
        {/* Every page gets a first-level heading. The tool's name is already on
            screen as the current tab, so this one is for screen readers. A page
            that names the tool has a heading of its own. */}
        {href ? null : <h1 className="sr-only">{tool.name}</h1>}
        {children}
      </>
    );
  }

  const Phone = ON_A_PHONE[pathname];
  return Phone ? <Phone /> : <OnAPhone name={tool.name} />;
}

/** What a phone can do instead: a dead end lost the people who arrived from a link on one. */
function OnAPhone({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const here = [GUESTS, ...TOOLS.filter((candidate) => !candidate.preview && worksOnAPhone(candidate.href))];
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-16">
      <h1 className="text-2xl">{name} needs a wider screen</h1>
      <p>It is built for a laptop or a desktop, or a tablet turned on its side. Your wedding is saved in this browser, so open the same link there, or sign in to carry it across.</p>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}
        className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded border border-charcoal/15 px-4 py-2 text-sm text-charcoal transition hover:border-gold"
      >
        <LinkIcon size={15} aria-hidden /> {copied ? "Link copied" : "Copy the link for later"}
      </button>
      <h2 className="mt-4 text-lg">On this screen you can</h2>
      <ul className="grid grid-cols-2 gap-2">
        {here.map((tab) => (
          <li key={tab.href}>
            <Link href={tab.href} className="flex min-h-11 items-center gap-2 rounded border border-charcoal/10 px-3 py-2 text-sm text-charcoal hover:border-gold">
              <tab.icon size={15} aria-hidden className="text-slate" /> {tab.name}
            </Link>
          </li>
        ))}
      </ul>
      <p>
        <Link href="/" className="text-charcoal underline underline-offset-4">
          Back to the overview
        </Link>
      </p>
    </div>
  );
}
