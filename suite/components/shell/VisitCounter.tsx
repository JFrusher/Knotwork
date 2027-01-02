"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { countVisit } from "@/lib/usage/count";
import { STEPS } from "@/lib/usage/steps";

// In memory only: a reload counts again.
const counted = new Set<string>();

/** Counts each listed page opened, once a load with the example up and once without. */
export function VisitCounter() {
  const pathname = usePathname();
  const ready = useKnotworkStore((s) => s.status === "ready");
  useEffect(() => {
    // Read, not watched: the example arriving on a page is not the page being opened again.
    const example = isExampleWedding(useKnotworkStore.getState().raw);
    const key = `${pathname} ${example}`;
    if (!ready || !Object.hasOwn(STEPS, pathname) || counted.has(key)) return;
    counted.add(key);
    countVisit(pathname, example);
  }, [pathname, ready]);
  return null;
}
