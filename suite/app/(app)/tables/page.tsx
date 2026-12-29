import type { Metadata } from "next";
import { TablesClient } from "./TablesClient";

// Unlisted until its switch is on: the toolbox is where `tables` is asked for.
export const metadata: Metadata = {
  title: "Tables",
  description: "How each table is laid, for your venue: every place, and what stands in the middle.",
};

export default function TablesPage() {
  return (
    <>
      {/* The tool's name is on screen as the current tab; this one is for screen readers. */}
      <h1 className="sr-only">Tables</h1>
      <TablesClient />
    </>
  );
}
