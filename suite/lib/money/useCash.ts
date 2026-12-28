"use client";

import { useMemo } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { cashIn } from "./pounds";

export function useCash(): (amount: number) => string {
  const currency = useKnotworkStore((s) => s.doc.event.currency);
  return useMemo(() => cashIn({ currency }), [currency]);
}
