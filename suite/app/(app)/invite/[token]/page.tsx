"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { browserClient } from "@/lib/accounts/browserClient";
import { SignInFailed } from "@/components/shell/SignInFailed";
import { reportError } from "@/lib/sentry/report";
import { JoinInstead } from "./JoinInstead";

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [status, setStatus] = useState<"checking" | "signed-out" | "accepting" | "done" | "error">(
    "checking",
  );
  const [message, setMessage] = useState<string | null>(null);
  const client = browserClient();
  // Set when their own wedding is what stands in the way.
  const [blocked, setBlocked] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client) {
      setStatus("error");
      setMessage("Accounts are not set up on this deployment.");
      return;
    }
    client
      .auth.getUser()
      .then(async ({ data }) => {
        if (!data.user) {
          setStatus("signed-out");
          return;
        }
        setStatus("accepting");
        const response = await fetch(`/api/accounts/invite/${token}`, { method: "POST" });
        // An unhandled server error comes back as HTML, and parsing that would
        // reject inside this callback — leaving the page stuck on "One moment…"
        // with nothing on screen to explain why.
        const body = (await response.json().catch(() => null)) as { error?: string; weddingId?: string; reason?: string } | null;
        if (response.ok && body?.weddingId) {
          setStatus("done");
          // Through `/open`, a full load: this device opens the wedding just
          // joined, sync starts with it, and a wedding already on this device
          // is asked about rather than replaced.
          window.location.assign(`/open/${body.weddingId}`);
        } else {
          if (body?.reason === "already-in-a-wedding") setBlocked(data.user.id);
          setStatus("error");
          setMessage(body?.error ?? "That invite could not be accepted.");
        }
      })
      .catch((cause: unknown) => {
        reportError(cause, "accepting an invite");
        setStatus("error");
        setMessage("Something went wrong. Please try again.");
      });
  }, [client, token, attempt]);

  return (
    <div className="mx-auto max-w-md px-6 py-12 text-center sm:py-16">
      <h1 className="font-display text-3xl text-charcoal">You&rsquo;re invited</h1>

      <div className="mt-6">
        {(status === "checking" || status === "accepting") && (
          <p className="text-slate">One moment…</p>
        )}

        {status === "signed-out" && (
          <div className="space-y-4">
            <SignInFailed />
            <p className="text-slate">Sign in, or make an account in one step, and you join the wedding.</p>
            <Link
              href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
              className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm text-charcoal transition hover:bg-gold/25"
            >
              Sign in
            </Link>
          </div>
        )}

        {status === "done" && (
          <p role="status" className="rounded border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-charcoal">
            You&rsquo;re in — opening the wedding…
          </p>
        )}

        {status === "error" && (
          <p role="alert" className="rounded border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
            {message}
          </p>
        )}

        {status === "error" && blocked && (
          <JoinInstead
            me={blocked}
            onLeft={() => {
              setBlocked(null);
              setAttempt((n) => n + 1);
            }}
          />
        )}
      </div>
    </div>
  );
}
