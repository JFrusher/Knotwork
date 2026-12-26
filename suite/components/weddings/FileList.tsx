"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { MAX_FILE_BYTES, safeFileName, type ClientFile } from "@/lib/planner/files";

/** The server's own words for what went wrong, or `fallback`. */
export async function reply<T>(response: Response, fallback: string): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? fallback);
  return body;
}

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export const sendJson = (url: string, method: string, body: object) =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Puts one file where `url` says it may go. */
export async function uploadFile(url: string, of: Record<string, string>, name: string, file: File): Promise<void> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is over 10 MB.");
  const { uploadUrl } = await reply<{ uploadUrl: string }>(await sendJson(url, "POST", { ...of, name }), "That file could not be saved.");
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": file.type || "application/octet-stream" }, body: file });
  if (!put.ok) throw new Error("That file could not be saved. Check your connection and try again.");
}

interface Props {
  /** The route that lists, takes and deletes these files. */
  url: string;
  /** Whose they are, sent with every request. */
  of: Record<string, string>;
  /** Shown beside each file, with a way to do something with it that reloads the list. */
  extra?: (file: ClientFile, run: (work: () => Promise<unknown>) => Promise<void>, busy: boolean) => ReactNode;
  /** The list and whatever else the route says about it, once read. */
  files: ClientFile[] | null;
  onReload: () => Promise<void>;
  /** What to call a file on screen, where its stored name is not it. */
  shown?: (name: string) => string;
  /** False where files are added somewhere else. */
  canAdd?: boolean;
}

/** Files that can be opened, added and deleted. Each change happens at once. */
export function FileList({ url, of, extra, files, onReload, shown = (name) => name, canAdd = true }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const confirm = useConfirm();
  const say = (cause: unknown) => setProblem(cause instanceof Error ? cause.message : String(cause));

  useEffect(() => {
    onReload().catch(say);
  }, [onReload]);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
      await onReload();
    } catch (cause) {
      say(cause);
    }
    setBusy(false);
  }

  async function remove(name: string) {
    const yes = await confirm({ title: `Delete ${shown(name)}?`, body: "It cannot be brought back.", action: "Delete", tone: "danger" });
    if (yes) await run(async () => reply(await sendJson(url, "DELETE", { ...of, name }), "That file could not be deleted."));
  }

  return (
    <>
      <ul className="space-y-1">
        {files?.map((file) => (
          <li key={file.name} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words text-sm">
              <a href={file.url} className="text-charcoal underline">
                {shown(file.name)}
              </a>{" "}
              ({size(file.size)})
            </span>
            <span className="flex gap-2">
              {extra?.(file, run, busy)}
              <Button icon={X} tone="danger" disabled={busy} title={`Delete ${shown(file.name)}`} onClick={() => void remove(file.name)}>
                <span className="sr-only">Delete {shown(file.name)}</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {files?.length === 0 ? <p className="text-sm">Nothing yet.</p> : null}
      {canAdd ? (
        <label className="mt-3 block text-sm text-charcoal">
          Add a file (up to 10 MB)
          <input
            type="file"
            disabled={busy || files === null}
            className="mt-1 block w-full text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void run(() => uploadFile(url, of, safeFileName(file.name), file));
            }}
          />
        </label>
      ) : null}
      {problem ? <p role="alert" className="mt-2 text-sm text-danger">{problem}</p> : null}
    </>
  );
}
