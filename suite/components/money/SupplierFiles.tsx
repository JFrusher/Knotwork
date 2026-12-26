"use client";

import { useCallback, useState } from "react";
import { FileList, reply } from "@/components/weddings/FileList";
import { readQuoteFileName, type ClientFile } from "@/lib/planner/files";
import type { Team } from "@/lib/model/types";
import { EYEBROW } from "@/components/ui/eyebrow";

/** The download is named after the file, not after how it is stored. */
function named(file: ClientFile, name: string): ClientFile {
  const url = new URL(file.url);
  url.searchParams.set("download", name);
  return { ...file, url: url.toString() };
}

/**
 * The quotes kept with suppliers. One stays when its supplier is removed, so
 * Undo loses nothing: it is listed here until somebody deletes it.
 */
export function SupplierFiles({ wedding, account, teams }: { wedding: string; account: string; teams: readonly Team[] }) {
  const [files, setFiles] = useState<ClientFile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(true);
    const response = await fetch(`/api/wedding-files?wedding=${wedding}&account=${encodeURIComponent(account)}`);
    const read = await reply<{ files: ClientFile[] }>(response, "The suppliers' files could not be loaded.");
    setFiles(read.files.flatMap((file) => {
      const quote = readQuoteFileName(file.name);
      return quote ? [named(file, quote.name)] : [];
    }));
    setFailed(false);
  }, [wedding, account]);

  const shown = (stored: string) => {
    const quote = readQuoteFileName(stored);
    if (!quote) return stored;
    const team = teams.find((t) => t.id === quote.teamId);
    return `${team?.name ?? "A supplier since removed"}: ${quote.name}`;
  };

  return (
    <section aria-labelledby="supplier-files" hidden={!failed && !files?.length} className="mt-10">
      <h2 id="supplier-files" className={`mb-3 text-slate ${EYEBROW}`}>
        Files from suppliers
      </h2>
      <FileList url="/api/wedding-files" of={{ wedding, account }} files={files} onReload={load} shown={shown} canAdd={false} />
    </section>
  );
}
