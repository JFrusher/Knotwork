"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { changesFor, KIND_NAMES, KINDS, type Kind } from "@/lib/library/items";
import type { LibraryListing } from "@/lib/library/store";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { BIG_FIELD, Problem } from "@/components/auth/AuthCard";

async function read<T>(url: string, fallback: string): Promise<T> {
  const response = await fetch(url);
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? fallback);
  return body;
}

/** What a planner picked from their library to begin a client's wedding with: at most one of each kind. */
export function useStartFrom(wanted: boolean) {
  const [items, setItems] = useState<LibraryListing[] | null>(null);
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const failed = (cause: unknown) => setProblem(cause instanceof Error ? cause.message : String(cause));

  useEffect(() => {
    if (!wanted) return;
    read<{ items: LibraryListing[] }>("/api/library", "Your library could not be loaded.").then((body) => setItems(body.items), failed);
  }, [wanted]);

  /** False when something picked could not be put in; it says why. */
  async function apply(): Promise<boolean> {
    setBusy(true);
    setProblem(null);
    try {
      // All fetched before any is put in, so a failure leaves nothing half done.
      const chosen = await Promise.all(
        KINDS.flatMap((kind) => (picked[kind] ? [{ kind, id: picked[kind] }] : [])).map(async ({ kind, id }) => ({
          kind,
          content: (await read<{ content: Record<string, unknown> }>(`/api/library/${id}`, "It could not be loaded.")).content,
        })),
      );
      for (const { kind, content } of chosen) {
        const state = useKnotworkStore.getState();
        state.setSlices(changesFor(kind, content, state.raw), { label: "starting from your library" });
      }
      return true;
    } catch (cause) {
      failed(cause);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { items, picked, setPicked, apply, busy, problem };
}

export function StartFrom({ items, picked, setPicked, problem }: ReturnType<typeof useStartFrom>) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm text-slate">Start from your library</legend>
      {items?.length === 0 ? (
        <p className="text-sm text-slate">
          Nothing kept yet. Keep a running order, checklist or room in your <Link href="/library" className="underline">library</Link> and new clients can start from it.
        </p>
      ) : null}
      {KINDS.map((kind) => {
        const ofKind = items?.filter((item) => item.kind === kind) ?? [];
        return ofKind.length === 0 ? null : (
          <label key={kind} className="block">
            <span className="mb-1 block text-sm text-slate">{KIND_NAMES[kind]}</span>
            <select value={picked[kind] ?? ""} onChange={(e) => setPicked({ ...picked, [kind]: e.target.value })} className={BIG_FIELD}>
              <option value="">None</option>
              {ofKind.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {problem ? <Problem>{problem}</Problem> : null}
    </fieldset>
  );
}
