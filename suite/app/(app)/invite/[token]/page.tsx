"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { browserClient } from "@/lib/accounts/browserClient";
import { callbackUrl } from "@/lib/accounts/callbackUrl";
import { readGreeting, type Greeting } from "@/lib/accounts/inviteGreeting";
import { enabledProviders } from "@/lib/accounts/providers";
import { daysUntil, longDate, todayIso } from "@/lib/dates";
import { PRIMARY_ACTION, QUIET_ACTION } from "@/components/ui/actions";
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
  // Most often their own link, opened again from the same message.
  const [used, setUsed] = useState(false);
  const [greeting, setGreeting] = useState<Greeting | null>(null);
  const [google, setGoogle] = useState(false);
  const next = `/invite/${token}`;

  useEffect(() => setGreeting(readGreeting(window.location.hash)), []);

  useEffect(() => {
    if (status !== "signed-out") return;
    enabledProviders()
      .then((providers) => setGoogle(providers.includes("google")))
      .catch((cause: unknown) => reportError(cause, "reading which sign-in providers are on"));
  }, [status]);

  async function withGoogle() {
    const { error } = await client!.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl(next) } });
    if (error) {
      setStatus("error");
      setMessage(error.message);
    }
  }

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
          if (body?.reason === "already-accepted") setUsed(true);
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
      {greeting?.names ? (
        <>
          <p className="text-sm text-slate">{greeting.from ? `${greeting.from} invited you` : "You\u2019re invited"}</p>
          <h1 className="mt-3 font-display text-4xl text-charcoal">{greeting.names}</h1>
          <Day date={greeting.date} />
          <p className="mt-6 rounded-lg bg-stone px-4 py-3 text-charcoal">
            Your running order, checklist, guest list and seating plan, to fill in together.
          </p>
        </>
      ) : (
        <h1 className="font-display text-3xl text-charcoal">You&rsquo;re invited</h1>
      )}

      <div className="mt-6">
        {(status === "checking" || status === "accepting") && (
          <p className="text-slate">One moment…</p>
        )}

        {status === "signed-out" && (
          <div className="space-y-4">
            <SignInFailed />
            <p className="text-slate">Sign in, or make an account in one step, and you join the wedding.</p>
            <div className="flex flex-col gap-3">
              {google && (
                <button type="button" className={PRIMARY_ACTION} onClick={() => void withGoogle()}>
                  Continue with Google
                </button>
              )}
              <Link href={`/login?next=${encodeURIComponent(next)}`} className={google ? QUIET_ACTION : PRIMARY_ACTION}>
                Use a passkey or email
              </Link>
            </div>
            {/* Not from the greeting: anyone holding a link can write that. */}
            <p className="text-sm text-slate">Whoever sent you this link can see and change this wedding.</p>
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

        {status === "error" && used && (
          <p className="mt-4 text-sm text-slate">
            If it was you who used it, you are already in.{" "}
            <Link href="/" className="underline">
              Open your plan
            </Link>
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

function Day({ date }: { date: string }) {
  if (!date) return null;
  const days = daysUntil(date, todayIso());
  return (
    <p className="mt-2 text-slate">
      {longDate(date)}
      {days > 1 ? ` · ${days} days to go` : ""}
    </p>
  );
}
