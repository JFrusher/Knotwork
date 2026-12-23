"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Settings, as a button of its own. Its mark is Knotwork's: the gold table
 * with its eight seats, the seats turned into a cog's teeth. It turns one
 * seat round when you point at it.
 */
export function SettingsButton() {
  const here = usePathname() === "/settings";
  return (
    <Link
      href="/settings"
      data-tour="shell.data"
      aria-label="Settings"
      title="Settings"
      aria-current={here ? "page" : undefined}
      className={`group inline-flex shrink-0 items-center gap-1.5 rounded border px-2.5 py-1.5 text-sm transition pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center hover:border-gold hover:text-charcoal ${
        here ? "border-gold text-charcoal" : "border-charcoal/15 text-slate"
      }`}
    >
      <SettingsMark />
      <span className="sr-only sm:not-sr-only">Settings</span>
    </Link>
  );
}

const TEETH = Array.from({ length: 8 }, (_, i) => i * 45);

function SettingsMark() {
  return (
    <svg viewBox="0 0 32 32" width="16" height="16" aria-hidden className="shrink-0">
      <g style={{ transformBox: "fill-box" }} className="origin-center transition-transform duration-500 ease-out group-hover:rotate-45 motion-reduce:transition-none">
        {TEETH.map((angle) => (
          <rect key={angle} x="13.6" y="2.4" width="4.8" height="6" rx="1.6" fill="currentColor" transform={`rotate(${angle} 16 16)`} />
        ))}
        <circle cx="16" cy="16" r="9" fill="currentColor" />
      </g>
      <circle cx="16" cy="16" r="5.6" fill="var(--color-parchment, #FDFBF7)" stroke="var(--color-gold, #D4AF37)" strokeWidth="2.2" />
    </svg>
  );
}
