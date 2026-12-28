"use client";

import dynamic from "next/dynamic";

/** Split out of the main bundle, as Boxes is: `ssr: false` is a Client Component API. */
const TablesBoard = dynamic(() => import("@/components/tables/TablesBoard").then((m) => m.TablesBoard), { ssr: false });

export function TablesClient() {
  return <TablesBoard />;
}
