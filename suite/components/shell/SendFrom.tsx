"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { EYEBROW } from "@/components/ui/eyebrow";

interface MailAccount {
  email: string | null;
  providers: Array<"google" | "microsoft">;
}

const NAMES = { google: "Gmail", microsoft: "Outlook" } as const;

/**
 * The address To send sends from. Knotwork asks Google or Microsoft for
 * permission to send only — it never reads the mailbox.
 */
export function SendFrom({ onNotice }: { onNotice: (text: string, tone: "ok" | "error") => void }) {
  const [account, setAccount] = useState<MailAccount | null>(null);

  useEffect(() => {
    const outcome = new URLSearchParams(window.location.search).get("mail");
    if (outcome === "connected") onNotice("Connected. Messages in To send can go from your own address now.", "ok");
    if (outcome === "failed") onNotice("That account could not be connected. Try again.", "error");
    void fetch("/api/mail/account")
      .then((r) => (r.ok ? (r.json() as Promise<MailAccount>) : null))
      .then(setAccount)
      .catch(() => onNotice("Your email settings could not be loaded. Reload the page to try again.", "error"));
  }, [onNotice]);

  if (!account || (!account.email && account.providers.length === 0)) return null;

  const disconnect = async () => {
    const response = await fetch("/api/mail/account", { method: "DELETE" }).catch(() => null);
    if (!response?.ok) return onNotice("Could not disconnect. Try again.", "error");
    setAccount({ ...account, email: null });
  };

  return (
    <section className="space-y-3 border-t border-charcoal/10 pt-6">
      <h2 className={`text-slate ${EYEBROW}`}>Send email from</h2>
      {account.email ? (
        <>
          <p className="text-sm text-slate">
            Messages in To send go from <span className="font-medium text-charcoal">{account.email}</span> when you press Send.
          </p>
          <Button onClick={() => void disconnect()}>Disconnect</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-slate">
            Send from your own address, straight from To send. Knotwork can only send what you press Send on — it never reads your inbox.
          </p>
          <div className="flex flex-wrap gap-2">
            {account.providers.map((p) => (
              <Button key={p} icon={Mail} onClick={() => window.location.assign(`/api/mail/connect/${p}`)}>
                Connect {NAMES[p]}
              </Button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
