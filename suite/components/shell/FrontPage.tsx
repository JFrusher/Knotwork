"use client";

import { useMemo, type ReactNode } from "react";
import { hasContent, summarise } from "@/lib/model/content";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Welcome } from "./Welcome";

/**
 * The welcome while the wedding is empty; the dashboard from the moment it is
 * not. The welcome also stands in while the stored wedding is read, so the
 * page the server sends says what Knotwork is; someone with a wedding sees it
 * for that moment before their dashboard.
 */
export function FrontPage({ dashboard }: { dashboard: ReactNode }) {
  const status = useKnotworkStore((s) => s.status);
  const raw = useKnotworkStore((s) => s.raw);
  // Only once ready: an unreadable wedding is kept as it was found, and
  // summarising it would throw — the dashboard is where that is reported.
  const empty = useMemo(() => status === "ready" && !hasContent(summarise(raw)), [status, raw]);

  // The welcome until the stored wedding is read, not a placeholder: it is all
  // the server can send, and crawlers that run no script see only that.
  if (status === "idle" || status === "loading" || empty) return <Welcome />;
  return dashboard;
}
