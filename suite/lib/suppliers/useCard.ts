"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/lib/sentry/report";
import { supplierCardSchema, type SupplierCard } from "./card";

/** What a supplier's card link holds, or why it could not be opened. */
export function useCard(token: string): { card: SupplierCard | null; problem: string | null } {
  const [card, setCard] = useState<SupplierCard | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const response = await fetch(`/api/suppliers/card/${token}`);
        if (!response.ok) {
          setProblem(response.status === 404 ? "This card is not live. Check with the supplier." : "This card could not be opened just now. Try again in a moment.");
          return;
        }
        const opened = supplierCardSchema.parse(((await response.json()) as { card: unknown }).card);
        if (live) setCard(opened);
      } catch (cause) {
        reportError(cause, "opening a supplier card");
        if (live) setProblem("This card could not be opened. Try again in a moment.");
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  return { card, problem };
}
