"use client";

import { useCallback, useState } from "react";
import { FileList, reply, uploadFile } from "@/components/weddings/FileList";
import { quoteFileName, readQuoteFileName, type ClientFile } from "@/lib/planner/files";
import type { Team } from "@/lib/model/types";
import { EYEBROW } from "@/components/ui/eyebrow";

export interface Member {
  wedding: string;
  account: string;
}

/** Keeps a supplier's quote file with them, whether or not the quote has gone to the budget. */
export function KeepFile({ wedding, account, teamId, name, onKept }: Member & { teamId: string; name: string; onKept: () => void }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  async function keep(files: File[]) {
    setBusy(true);
    setProblem("");
    setSaid("Keeping the file…");
    const missed: string[] = [];
    // Each is tried: one that is too big must not stop the rest.
    for (const file of files) {
      try {
        await uploadFile("/api/wedding-files", { wedding, account }, quoteFileName(teamId, file.name), file);
      } catch (cause) {
        missed.push(`${file.name}: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }
    setBusy(false);
    setSaid(missed.length === 0 ? "Kept. It is listed further down this page." : "");
    if (missed.length > 0) setProblem(`Not kept. ${missed.join(" ")}`);
    onKept();
  }

  return (
    <div>
      <label className="flex flex-col gap-1">
        Keep a file with {name} (PDF or photos, up to 10 MB each)
        <input
          type="file"
          multiple
          accept="image/*,application/pdf"
          disabled={busy}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length > 0) void keep(files);
          }}
          className="w-full"
        />
      </label>
      <p role="status">{said}</p>
      {problem ? (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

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
    setFailed(false);
    const response = await fetch(`/api/wedding-files?wedding=${wedding}&account=${encodeURIComponent(account)}`);
    const read = await reply<{ files: ClientFile[] }>(response, "The suppliers' files could not be loaded.").catch((cause: unknown) => {
      // The section shows itself, to say why.
      setFailed(true);
      throw cause;
    });
    setFiles(read.files.flatMap((file) => {
      const quote = readQuoteFileName(file.name);
      return quote ? [named(file, quote.name)] : [];
    }));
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
