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
import { InviteCouple } from "./InviteCouple";

const dismissedKey = (weddingId: string) => `knotwork.partnerNudge.dismissed.${weddingId}`;

/** Who is still to be asked in: the other half of a couple on their own, or a planner's couple. */
async function missing(weddingId: string): Promise<"partner" | "couple" | null> {
  const client = browserClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const response = await fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`);
  if (!response.ok) throw new Error(`members: ${response.status}`);
  const { people } = (await response.json()) as { people: PersonRecord[] };
  const couple = people.filter((person) => person.role === "partner");
  if (couple.length === 1 && couple[0]!.userId === data.user.id) return "partner";
  const planner = people.find((person) => person.role === "planner");
  return couple.length === 0 && planner?.userId === data.user.id ? "couple" : null;
}

/** On the front page until the couple are both there, or say "Not now": a link to send, made where it is asked for. */
export function InvitePartner() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [shown, setShown] = useState<"partner" | "couple" | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setShown(null);
    setLink(null);
    if (!weddingId) return;
    let gone = false;
    missing(weddingId)
      .then((who) => !gone && setShown(who))
      .catch((cause: unknown) => reportError(cause, "looking for a partner"));
    return () => {
      gone = true;
    };
  }, [weddingId]);

  if (!shown || !weddingId) return null;
  if (shown === "partner" && localStorage.getItem(dismissedKey(weddingId)) !== null) return null;
  if (shown === "couple") return <InviteCouple key={weddingId} weddingId={weddingId} />;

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
          <>
            <Button icon={UserPlus} disabled={busy} onClick={() => void make()}>
              Invite your partner
            </Button>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(dismissedKey(weddingId), new Date().toISOString());
                setShown(null);
              }}
              className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal"
            >
              Not now
            </button>
          </>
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
