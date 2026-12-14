"use client";

import { useSyncExternalStore } from "react";

/** How this person likes the overview, on this device. Never in the wedding: a partner can have it their way. */
const KEY = "knotwork.overview";

export const ACCENTS = {
  gold: { name: "Champagne", color: "#d4af37" },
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

function current(): OverviewPrefs {
  if (cached) return cached;
  const saved = localStorage.getItem(KEY);
  cached = { ...DEFAULTS, ...(saved ? (JSON.parse(saved) as Partial<OverviewPrefs>) : {}) };
  return cached;
}

export function setOverviewPrefs(change: Partial<OverviewPrefs>): void {
  cached = { ...current(), ...change };
  localStorage.setItem(KEY, JSON.stringify(cached));
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The server renders the defaults; the browser's own choices take over once it runs. */
export function useOverviewPrefs(): OverviewPrefs {
  return useSyncExternalStore(subscribe, current, () => DEFAULTS);
}
