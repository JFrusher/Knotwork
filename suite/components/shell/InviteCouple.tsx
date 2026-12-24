"use client";

import { useEffect, useRef, useState } from "react";
import { Mail } from "lucide-react";
import { CopyButton } from "@/components/guests/CopyButton";
import { Button, TextField } from "@/components/ui/controls";
import { withGreeting } from "@/lib/accounts/inviteGreeting";
import { createInviteLink } from "@/lib/accounts/inviteLink";
import { email } from "@/lib/assistant/reach";
import { fetchBrand } from "@/lib/brand/brand";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** The planner's way to bring the couple in: a message written for them, sent from their own email. */
export function InviteCouple({ weddingId }: { weddingId: string }) {
  const names = useKnotworkStore((s) => s.doc.event.coupleNames.trim());
  const date = useKnotworkStore((s) => s.doc.event.date);
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [shownLink, setShownLink] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One link for both buttons: each new one is another way into the wedding.
  const made = useRef<string | null>(null);

  useEffect(() => {
    fetchBrand()
      .then((brand) => brand && setFrom((typed) => typed || brand.name))
      .catch((cause: unknown) => reportError(cause, "reading the planner's details"));
  }, []);

  const subject = names ? `${names}, your wedding plan is ready` : "Your wedding plan is ready";
  const body = (link: string) =>
    [
      "Hello both,",
      "I have set up your plan. Your guest list, seating and running order are in one place, and we can both change it.",
      `Open it here: ${link}`,
      "The link works once, for 14 days, so it is for one of you. Once you are in, send the other their own from the front page.",
      from.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");

  // Added as it is used, so what was typed after the link was made still goes with it.
  const greeted = (link: string) => withGreeting(link, { names, date, from: from.trim() });

  async function withLink(then: (link: string) => void) {
    setBusy(true);
    setProblem(null);
    try {
      made.current ??= await createInviteLink(weddingId, "partner");
      then(made.current);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="invite-couple" className="mt-6 space-y-3 rounded-lg border border-gold bg-gold/10 px-4 py-4">
      <h2 id="invite-couple" className="font-display text-xl text-charcoal">
        Invite {names || "the couple"}
      </h2>
      <p className="text-sm text-charcoal">Their wedding is ready. This goes from your own email.</p>
      {/* Locked while the link is made: the draft is written from what was here when the button was pressed. */}
      <fieldset disabled={busy} className="space-y-3">
        <TextField label="Their email" type="email" value={to} onChange={setTo} />
        <TextField label="Your name and business" value={from} onChange={setFrom} />
      </fieldset>
      <div className="rounded border border-charcoal/10 bg-parchment p-3 text-sm text-charcoal">
        <p className="font-medium">{subject}</p>
        <p className="mt-2 whitespace-pre-line">{body("(their private link)")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button tone="primary" icon={Mail} disabled={busy} onClick={() => void withLink((link) => window.location.assign(email(to, subject, body(greeted(link))).href))}>
          Open in my email app
        </Button>
        {shownLink ? (
          <CopyButton text={greeted(shownLink)} label="Copy invite" />
        ) : (
          <Button disabled={busy} onClick={() => void withLink(setShownLink)}>
            Make a link to copy
          </Button>
        )}
      </div>
      {shownLink ? (
        <p role="status" className="text-sm text-charcoal">
          Your link is ready. Press Copy invite to copy it.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
