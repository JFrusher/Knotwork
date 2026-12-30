"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { localDay, longDate } from "@/lib/dates";
import { liveOrigin } from "@/lib/moved";

interface Link {
  token: string;
  acceptedName: string | null;
  acceptedAt: string | null;
  acceptedVersion: number | null;
}

/** On a saved quote: the link a client accepts it through, and their yes once given. */
export function QuoteLink({ account, id, version, unsaved }: { account: string; id: string; version: number; unsaved: boolean }) {
  const [link, setLink] = useState<Link | null>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/planner/bills/accept?account=${encodeURIComponent(account)}&id=${id}`);
    const body = (await response.json().catch(() => null)) as { link?: Link | null; error?: string } | null;
    if (!response.ok || body?.link === undefined) return setProblem(body?.error ?? "The link could not be read.");
    setLink(body.link);
  }, [account, id]);

  useEffect(() => {
    void load().catch(() => setProblem("The link could not be read."));
  }, [load]);

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/bills/accept", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ account, id }) }).catch(() => null);
    if (response?.ok) await load().catch(() => setProblem("The link could not be read."));
    else setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That could not be saved.");
    setBusy(false);
  }

  return (
    <section aria-label="Accepting online" className="mt-6 rounded border border-charcoal/15 p-4 text-sm text-charcoal print:hidden">
      {link?.acceptedAt ? (
        <>
          <p>
            Accepted by {link.acceptedName} on {longDate(localDay(new Date(link.acceptedAt)))}.
          </p>
          {link.acceptedVersion === version ? null : <p>You have changed it since. Their link still shows what they accepted.</p>}
        </>
      ) : null}
      {link ? (
        <p className="break-all">
          Their link:{" "}
          <a href={`/quote/${link.token}`} target="_blank" rel="noreferrer" className="underline">
            {`${liveOrigin()}/quote/${link.token}`}
          </a>
        </p>
      ) : null}
      {link === null ? (
        <Button disabled={busy || unsaved} onClick={() => void send("POST")}>
          Make a link for them to accept
        </Button>
      ) : link && !link.acceptedAt ? (
        <Button disabled={busy} tone="danger" onClick={() => void send("DELETE")}>
          Withdraw the link
        </Button>
      ) : null}
      {problem ? (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
