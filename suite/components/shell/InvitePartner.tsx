"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { CopyButton } from "@/components/guests/CopyButton";
import { Button } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { createInviteLink } from "@/lib/accounts/inviteLink";
import type { PersonRecord } from "@/lib/accounts/store";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** Whether this wedding has one of its couple on it, and that one is the person here. */
async function alone(weddingId: string): Promise<boolean> {
  const client = browserClient();
  if (!client) return false;
  const { data } = await client.auth.getUser();
  if (!data.user) return false;
  const response = await fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`);
  if (!response.ok) throw new Error(`members: ${response.status}`);
  const { people } = (await response.json()) as { people: PersonRecord[] };
  const couple = people.filter((person) => person.role === "partner");
  return couple.length === 1 && couple[0]!.userId === data.user.id;
}

/** On the front page until the other half of the couple has joined: a link to send them, made where it is asked for. */
export function InvitePartner() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [shown, setShown] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setShown(false);
    setLink(null);
    if (!weddingId) return;
    let gone = false;
    alone(weddingId)
      .then((is) => !gone && setShown(is))
      .catch((cause: unknown) => reportError(cause, "looking for a partner"));
    return () => {
      gone = true;
    };
  }, [weddingId]);

  if (!shown || !weddingId) return null;

  async function make() {
    setBusy(true);
    setProblem(null);
    try {
      setLink(await createInviteLink(weddingId!, "partner"));
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Invite your partner" className="mt-6 rounded-lg border border-charcoal/10 bg-stone/50 px-4 py-3">
      <p className="text-sm text-charcoal">Plan this together: your partner gets the same wedding on their own phone.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {link ? (
          <>
            <CopyButton text={link} label="Copy invite" />
            <span role="status" className="text-xs text-slate">Works once, for 14 days. Send it only to them.</span>
          </>
        ) : (
          <Button icon={UserPlus} disabled={busy} onClick={() => void make()}>
            Invite your partner
          </Button>
        )}
      </div>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
