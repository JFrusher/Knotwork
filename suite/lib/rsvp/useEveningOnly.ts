"use client";

import { useMemo } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { eveningOnly } from "./dining";

export function useEveningOnly(): ReadonlySet<string> {
  const doc = useKnotworkStore((s) => s.doc);
  return useMemo(() => eveningOnly(doc), [doc]);
}
