"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button, Panel } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { MAX_FILE_BYTES, safeFileName, type ClientFile } from "@/lib/planner/files";

/** The server's own words for what went wrong, or `fallback`. */
async function reply<T>(response: Response, fallback: string): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? fallback);
  return body;
}

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

async function loadFiles(clientId: string, account: string): Promise<ClientFile[]> {
  const response = await fetch(`/api/planner/files?client=${clientId}&account=${encodeURIComponent(account)}`);
  return (await reply<{ files: ClientFile[] }>(response, "Their files could not be loaded.")).files;
}

/** Contracts and anything else kept for one client. Each change happens at once, not on the panel's Save. */
export function ClientFiles({ clientId, account }: { clientId: string; account: string }) {
  const [files, setFiles] = useState<ClientFile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const confirm = useConfirm();

  useEffect(() => {
    loadFiles(clientId, account).then(setFiles, (cause: unknown) => setProblem(cause instanceof Error ? cause.message : String(cause)));
  }, [clientId, account]);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
      setFiles(await loadFiles(clientId, account));
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
    setBusy(false);
  }

  const send = (method: string, name: string) =>
    fetch("/api/planner/files", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ client: clientId, account, name }) });

  async function add(file: File) {
    if (file.size > MAX_FILE_BYTES) throw new Error("That file is over 10 MB.");
    const { uploadUrl } = await reply<{ uploadUrl: string }>(await send("POST", safeFileName(file.name)), "That file could not be saved.");
    const put = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": file.type || "application/octet-stream" }, body: file });
    if (!put.ok) throw new Error("That file could not be saved. Check your connection and try again.");
  }

  async function remove(name: string) {
    const yes = await confirm({ title: `Delete ${name}?`, body: "It cannot be brought back.", action: "Delete", tone: "danger" });
    if (yes) await run(async () => reply(await send("DELETE", name), "That file could not be deleted."));
  }

  return (
    <Panel title="Contracts and files">
      <ul className="space-y-1">
        {files?.map((file) => (
          <li key={file.name} className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words text-sm">
              <a href={file.url} className="text-charcoal underline">
                {file.name}
              </a>{" "}
              ({size(file.size)})
            </span>
            <Button icon={X} tone="danger" disabled={busy} title={`Delete ${file.name}`} onClick={() => void remove(file.name)}>
              <span className="sr-only">Delete {file.name}</span>
            </Button>
          </li>
        ))}
      </ul>
      {files?.length === 0 ? <p className="text-sm">Nothing yet.</p> : null}
      <label className="mt-3 block text-sm text-charcoal">
        Add a file (up to 10 MB)
        <input
          type="file"
          disabled={busy || files === null}
          className="mt-1 block w-full text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void run(() => add(file));
          }}
        />
      </label>
      {problem ? <p role="alert" className="mt-2 text-sm text-danger">{problem}</p> : null}
    </Panel>
  );
}
