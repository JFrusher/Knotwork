import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { TABS, type TabId } from "@/components/settings/tabs";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "wedding" } = await searchParams;
  if (!TABS.some((t) => t.id === tab)) notFound();
  return <SettingsPage tab={tab as TabId} />;
}
