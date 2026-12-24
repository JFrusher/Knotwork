"use client";

import { useCallback, useState } from "react";
import { Button, Panel } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { FileList, reply, sendJson } from "@/components/weddings/FileList";
import type { ClientFile } from "@/lib/planner/files";

/** Contracts and anything else kept for one client. Each change happens at once, not on the panel's Save. */
export function ClientFiles({ clientId, account, wedding }: { clientId: string; account: string; wedding: string | null }) {
  const [files, setFiles] = useState<ClientFile[] | null>(null);
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const response = await fetch(`/api/planner/files?client=${clientId}&account=${encodeURIComponent(account)}`);
    setFiles((await reply<{ files: ClientFile[] }>(response, "Their files could not be loaded.")).files);
  }, [clientId, account]);

  async function share(name: string) {
    const yes = await confirm({
      title: `Share ${name} with the couple?`,
      body: "Everyone on their wedding can then open and delete it. It moves to their shared files and cannot be made private again.",
      action: "Share",
    });
    if (!yes) return null;
    return async () => reply(await sendJson("/api/planner/files/share", "POST", { client: clientId, account, name }), "That file could not be shared.");
  }

  return (
    <Panel title="Contracts and files">
      <p className="mb-2 text-sm">
        {wedding ? "Only you see these. A file you share moves to the shared files on their wedding’s home page." : "Only you see these."}
      </p>
      <FileList
        url="/api/planner/files"
        of={{ client: clientId, account }}
        files={files}
        onReload={load}
        extra={
          wedding
            ? (file, run, busy) => (
                <Button disabled={busy} onClick={() => void share(file.name).then((work) => (work ? run(work) : undefined))}>
                  Share<span className="sr-only"> {file.name}</span> with the couple
                </Button>
              )
            : undefined
        }
      />
    </Panel>
  );
}
