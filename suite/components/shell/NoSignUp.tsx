"use client";

import Link from "next/link";
import { useState } from "react";
import { useConfirm } from "@/components/ui/Confirm";
import { startWithoutSigningUp } from "@/lib/accounts/anonymous";
import { reportError } from "@/lib/sentry/report";

/** Where a link would go before there is an account: make one with no email, or sign in. */
export function NoSignUp({ to, next, className }: { to: string; next?: string; className?: string }) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await startWithoutSigningUp(confirm);
    } catch (cause) {
      reportError(cause, "starting without an account");
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <p className={className}>
      To {to},{" "}
      <button type="button" disabled={busy} onClick={() => void start()} className="underline decoration-gold">
        go on without signing up
      </button>{" "}
      or{" "}
      <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="underline decoration-gold">
        sign in
      </Link>
      .{problem ? <span role="alert" className="mt-1 block text-warn">{problem}</span> : null}
    </p>
  );
}
