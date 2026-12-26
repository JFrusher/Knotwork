"use client";

import { useCallback, useEffect, useState } from "react";
import { FileList, reply } from "@/components/weddings/FileList";
import { browserClient } from "@/lib/accounts/browserClient";
import { readQuoteFileName, type ClientFile } from "@/lib/planner/files";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** Who is signed in, on which wedding. Nobody, on a device with no account. */
export function useMember(): { wedding: string; account: string } | null {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [member, setMember] = useState<{ wedding: string; account: string } | null>(null);
  useEffect(() => {
    setMember(null);
    const client = browserClient();
    if (!client || !weddingId) return;
    let gone = false;
    void client.auth.getUser().then(({ data }) => {
      if (!gone && data.user) setMember({ wedding: weddingId, account: data.user.id });
    });
    return () => {
      gone = true;
    };
  }, [weddingId]);
  return member;
}

/** Contracts, mood boards and the rest, on a planned wedding's front page: the planner and the couple both see them. */
export function SharedFiles() {
  const member = useMember();
  return member ? <Files key={`${member.wedding}:${member.account}`} {...member} /> : null;
}

function Files({ wedding, account }: { wedding: string; account: string }) {
  const [read, setRead] = useState<{ planned: boolean; files: ClientFile[] } | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(`/api/wedding-files?wedding=${wedding}&account=${encodeURIComponent(account)}`);
    setRead(await reply<{ planned: boolean; files: ClientFile[] }>(response, "The shared files could not be loaded."));
  }, [wedding, account]);

  // Suppliers' quotes are kept on the Money page.
  const files = read?.files.filter((file) => !readQuoteFileName(file.name)) ?? null;

  return (
    <section aria-labelledby="shared-files" hidden={read !== null && !read.planned && files?.length === 0} className="mt-6 rounded-lg border border-charcoal/10 bg-stone/50 px-4 py-4">
      <h2 id="shared-files" className="font-display text-xl text-charcoal">
        Shared files
      </h2>
      <p className="mb-2 text-sm">Shared between the couple and their planner. Everyone on this wedding can open, add and delete them.</p>
      <FileList url="/api/wedding-files" of={{ wedding, account }} files={files} onReload={load} />
    </section>
  );
}
