"use client";

import Link from "next/link";
import { AccountTab } from "./AccountTab";
import { CharisTab } from "./CharisTab";
import { DataTab } from "./DataTab";
import { LinksTab } from "./LinksTab";
import { ToolsTab } from "./ToolsTab";
import { WeddingTab } from "./WeddingTab";
import { TABS, type TabId } from "./tabs";
import { ToolUndo } from "@/components/shell/ToolUndo";


/** Every setting, one place each, a tab per area. `?tab=` is the address of each. */
export function SettingsPage({ tab, previews }: { tab: TabId; previews: string[] }) {
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <ToolUndo />
      <h1 className="font-display text-3xl text-charcoal">Settings</h1>
      <nav aria-label="Settings" className="mt-6 flex flex-wrap gap-1 border-b border-charcoal/10">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/settings?tab=${t.id}`}
            aria-current={t.id === tab ? "page" : undefined}
            className={`-mb-px rounded-t border-b-2 px-3 py-2 text-sm transition ${
              t.id === tab ? "border-gold text-charcoal" : "border-transparent text-slate hover:text-charcoal"
            }`}
          >
            {t.title}
          </Link>
        ))}
      </nav>
      {/* The tab's name, for the outline: the panels below are h3s. */}
      <h2 className="sr-only">{TABS.find((t) => t.id === tab)!.title}</h2>
      <div className="mt-8">
        {tab === "wedding" ? <WeddingTab /> : null}
        {tab === "tools" ? <ToolsTab previews={previews} /> : null}
        {tab === "charis" ? <CharisTab /> : null}
        {tab === "links" ? <LinksTab /> : null}
        {tab === "account" ? (
          <div className="space-y-12">
            <AccountTab />
            <DataTab />
          </div>
        ) : null}
      </div>
    </div>
  );
}
