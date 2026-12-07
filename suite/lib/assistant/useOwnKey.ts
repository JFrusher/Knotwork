"use client";

import { useSyncExternalStore } from "react";
import type { z } from "zod";
import type { ownKeySchema } from "./ownKey";

export type OwnKey = z.infer<typeof ownKeySchema>;

/** A key this person brought for Charis. Only in this browser; sent with each question, kept by no server. */
const KEY = "knotwork.charis.key";

let cached: OwnKey | null | undefined;
const listeners = new Set<() => void>();

export function currentOwnKey(): OwnKey | null {
  if (cached === undefined) {
    const saved = localStorage.getItem(KEY);
    cached = saved ? (JSON.parse(saved) as OwnKey) : null;
  }
  return cached;
}

export function setOwnKey(next: OwnKey | null): void {
  cached = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOwnKey(): OwnKey | null {
  return useSyncExternalStore(subscribe, currentOwnKey, () => null);
}
