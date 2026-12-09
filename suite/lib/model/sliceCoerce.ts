import type { Knotwork } from "@jfrusher/knotwork";

const cache = new WeakMap<object, Map<string, unknown>>();

/**
 * Anything a store selector calls must go through this.
 *
 * A selector that allocates returns a new reference on every render, which
 * under `useSyncExternalStore` is an infinite update loop — React error #185 —
 * not merely a slow render. `lib/model/selectors.test.ts` asserts referential
 * stability for every derived view; add new ones to it.
 */

export function cached<T>(doc: Knotwork, key: string, build: () => T): T {
  let slot = cache.get(doc);
  if (!slot) {
    slot = new Map();
    cache.set(doc, slot);
  }
  if (!slot.has(key)) slot.set(key, build());
  return slot.get(key) as T;
}

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);

export const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

export const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

export function list<T>(v: unknown, of: (item: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v) {
    const kept = of(item);
    if (kept !== null) out.push(kept);
  }
  return out;
}
