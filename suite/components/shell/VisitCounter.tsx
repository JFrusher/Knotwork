"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { countVisit } from "@/lib/usage/count";
import { STEPS } from "@/lib/usage/steps";

// In memory only: a reload counts again.
const counted = new Set<string>();

/** Counts each listed page once a load, saying whether the wedding on screen is the example. */
export function VisitCounter() {
  const pathname = usePathname();
  const ready = useKnotworkStore((s) => s.status === "ready");
  const example = useKnotworkStore((s) => isExampleWedding(s.raw));
  useEffect(() => {
    const key = `${pathname} ${example}`;
    if (!ready || !Object.hasOwn(STEPS, pathname) || counted.has(key)) return;
    counted.add(key);
    countVisit(pathname, example);
  }, [pathname, ready, example]);
  return null;
}
