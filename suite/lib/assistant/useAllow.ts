"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_ALLOW, type Allow } from "./allow";

/** This person's choices for Charis, on this device. Never in the wedding, never sent. */
const KEY = "knotwork.charis.allow";

let cached: Allow | null = null;
const listeners = new Set<() => void>();

/** Saved choices over the defaults: an area added later starts on, as it would for someone new. */
export function currentAllow(): Allow {
  if (cached) return cached;
  const saved = localStorage.getItem(KEY);
  const parsed = saved ? (JSON.parse(saved) as Partial<Allow>) : {};
  cached = {
    ...DEFAULT_ALLOW,
    ...parsed,
    reads: { ...DEFAULT_ALLOW.reads, ...parsed.reads },
    changes: { ...DEFAULT_ALLOW.changes, ...parsed.changes },
  };
  return cached;
}

export function setAllow(next: Allow): void {
  cached = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  for (const listener of listeners) listener();
}

/** For leaving a computer that is not yours: these choices are the person's, so they go too. */
export function forgetAllow(): void {
  localStorage.removeItem(KEY);
  cached = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The server renders the defaults; the browser's own choices take over once it runs. */
export function useAllow(): Allow {
  return useSyncExternalStore(subscribe, currentAllow, () => DEFAULT_ALLOW);
}
