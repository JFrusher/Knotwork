"use client";

import { useSyncExternalStore } from "react";

/** How this person likes the overview, on this device. Never in the wedding: a partner can have it their way. */
const KEY = "knotwork.overview";

export const ACCENTS = {
  gold: { name: "Champagne", color: "var(--color-gold)" },
  sage: { name: "Sage", color: "#7d9a78" },
  rose: { name: "Blush", color: "#c98a8a" },
  sea: { name: "Sea glass", color: "#6f95a8" },
} as const;
export type AccentId = keyof typeof ACCENTS;

export interface OverviewPrefs {
  accent: AccentId;
  /** Ids of the area cards the person has put away. */
  hidden: string[];
  /** Whether the Also left list is put away. */
  hideLeft: boolean;
}

const DEFAULTS: OverviewPrefs = { accent: "gold", hidden: [], hideLeft: false };

let cached: OverviewPrefs | null = null;
const listeners = new Set<() => void>();

/** What is stored, field by field: a hand-edited or older value costs the person that one choice, not the page. */
function read(saved: string | null): OverviewPrefs {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = saved ? JSON.parse(saved) : {};
  } catch {
    // Unreadable: start again from the defaults.
  }
  return {
    accent: typeof parsed.accent === "string" && parsed.accent in ACCENTS ? (parsed.accent as AccentId) : DEFAULTS.accent,
    hidden: Array.isArray(parsed.hidden) ? parsed.hidden.filter((id): id is string => typeof id === "string") : DEFAULTS.hidden,
    hideLeft: parsed.hideLeft === true,
  };
}

export function currentPrefs(): OverviewPrefs {
  cached ??= read(localStorage.getItem(KEY));
  return cached;
}

export function setOverviewPrefs(change: Partial<OverviewPrefs>): void {
  const next = { ...currentPrefs(), ...change };
  // Stored first: if the browser refuses, nothing claims to have changed.
  localStorage.setItem(KEY, JSON.stringify(next));
  cached = next;
  for (const listener of listeners) listener();
}

/** Another tab saved: read again rather than write over its choice with this tab's older copy. */
function onOtherTab(event: StorageEvent) {
  if (event.key !== KEY) return;
  cached = null;
  for (const listener of listeners) listener();
}

export function subscribeToPrefs(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onOtherTab);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onOtherTab);
  };
}

/** The server renders the defaults; the browser's own choices take over once it runs. */
export function useOverviewPrefs(): OverviewPrefs {
  return useSyncExternalStore(subscribeToPrefs, currentPrefs, () => DEFAULTS);
}
