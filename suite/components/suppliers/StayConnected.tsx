"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { reportError } from "@/lib/sentry/report";

type State = "offered" | "keeping" | "kept" | "signed-out";

/** On a supplier's sheet: keep this wedding in your own account, beside your others. */
export function StayConnected({ token }: { token: string }) {
  const [state, setState] = useState<State>("offered");
  const [problem, setProblem] = useState<string | null>(null);

  // No accounts on this deployment, so nowhere to keep it.
  if (!browserClient()) return null;

  const keep = async () => {
    setState("keeping");
    setProblem(null);
    try {
      const response = await fetch("/api/suppliers/kept", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, key: new URLSearchParams(window.location.hash.slice(1)).get("k") }),
      });
      if (response.ok) return setState("kept");
      if (response.status === 401) return setState("signed-out");
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setProblem(body?.error ?? "That did not go through. Try again in a moment.");
    } catch (cause) {
      reportError(cause, "keeping a supplier link");
      setProblem("That did not go through. Try again in a moment.");
    }
    setState("offered");
  };

  return (
    <section aria-labelledby="stay" className="mt-6 rounded border border-charcoal/10 px-4 py-4">
      <h2 id="stay" className="text-lg text-charcoal">
        Stay connected
      </h2>
      <div aria-live="polite">
        {state === "kept" ? (
          <p className="text-sm text-slate">
            Kept. You can find it under <Link href="/booked" className="underline">Your bookings</Link>.
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate">Keep this wedding in an account of your own, so you never need to find this link again.</p>
            <Button disabled={state === "keeping"} onClick={() => void keep()}>
              Keep this wedding
            </Button>
          </>
        )}
        {state === "signed-out" ? (
          <p className="mt-2 text-sm text-slate">
            <Link href="/login?next=%2Fbooked" target="_blank" className="underline">
              Sign in or make an account
            </Link>
            , which opens in a new tab. Then come back here and press the button again.
          </p>
        ) : null}
        {problem ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {problem}
          </p>
        ) : null}
      </div>
    </section>
  );
}
