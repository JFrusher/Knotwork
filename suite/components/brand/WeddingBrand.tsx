"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchBrand, type Brand } from "@/lib/brand/brand";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { PlannedBy } from "./PlannedBy";

/** The planner's mark on the wedding's front page, where it has a planner with one. */
export function WeddingBrand() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [brand, setBrand] = useState<Brand | null>(null);
  useEffect(() => {
    setBrand(null);
    if (!weddingId) return;
    let gone = false;
    fetchBrand(weddingId)
      .then((read) => !gone && setBrand(read))
      .catch((cause: unknown) => reportError(cause, "reading the planner's details"));
    return () => {
      gone = true;
    };
  }, [weddingId]);
  return brand ? (
    <>
      <PlannedBy brand={brand} />
      <p className="-mt-4 mb-6 text-sm text-slate">
        Everyone on this wedding, planner included, can see and change the plan.{" "}
        <Link href="/settings?tab=account" className="underline">
          Who has access
        </Link>
      </p>
    </>
  ) : null;
}
