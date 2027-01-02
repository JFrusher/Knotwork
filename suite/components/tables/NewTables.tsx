"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { readSeating, readTableSetups } from "@/lib/model/slices";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { daysUntil, todayIso } from "@/lib/dates";
import { TOOLS } from "@/lib/tools";
import { Button } from "@/components/ui/controls";
import { LayItself } from "./LayItself";

const TOOL = TOOLS.find((tool) => tool.id === "tables")!;
const dismissedKey = (weddingId: string | null) => `knotwork.newTables.dismissed.${weddingId ?? "device"}`;

/**
 * The front page's word that Tables is new, with a table laying itself.
 *
 * For a wedding with tables that has not laid any. Behind its switch, only
 * where it has been added already.
 */
export function NewTables() {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const setSlice = useKnotworkStore((s) => s.setSlice);
  const router = useRouter();
  // Hidden until read, so it never flashes at a couple who said "Not now".
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => setDismissed(localStorage.getItem(dismissedKey(weddingId)) !== null), [weddingId]);

  if (!ready || dismissed || isExampleWedding(raw)) return null;
  const hidden = hiddenToolIds(doc).has("tables");
  if ((TOOL.preview && hidden) || readTableSetups(doc).setups.length > 0 || Object.keys(readSeating(doc).tables).length === 0) return null;
  // Nobody wants a new feature in the final week, or after the day.
  if (doc.event.date && daysUntil(doc.event.date, todayIso()) <= 7) return null;

  const notNow = () => {
    localStorage.setItem(dismissedKey(weddingId), new Date().toISOString());
    setDismissed(true);
  };
  const tryIt = () => {
    if (hidden) setSlice("tools", withTool(raw, "tables", true), { label: "adding Tables" });
    router.push("/tables");
  };

  return (
    <section aria-label="New: lay your tables" className="mb-8 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4">
      <h2 className="mb-3 font-serif text-xl text-charcoal">
        <span className="mr-2 rounded-full bg-charcoal px-2 py-0.5 align-middle font-sans text-xs text-parchment">New</span>
        Lay your tables
      </h2>
      <LayItself />
      <div className="mt-3 flex items-center gap-3">
        <Button tone="primary" onClick={tryIt}>Lay ours</Button>
        <button type="button" onClick={notNow} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Not now
        </button>
      </div>
    </section>
  );
}
