"use client";

import { send, useCanSend } from "@/lib/share/send";
import Link from "next/link";
import { NoSignUp } from "./NoSignUp";
import { useState } from "react";
import { Check as CheckIcon, Copy, Link2, Unlink } from "lucide-react";
import { browserClient } from "@/lib/accounts/browserClient";
import { linkUrl, useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { readSections } from "@/lib/site/site";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readSeating } from "@/lib/model/slices";
import { useWriters } from "@/lib/model/useSuite";
import { Button, Check, Panel } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";

/**
 * The guest link: names and table numbers, for guests to find their seat.
 *
 * On the account, like the wedding: no second passphrase, and any of the
 * couple or their planner can publish it. Once published it keeps itself
 * current (`GuestLinkKeeper`), because a link that sends a guest to the table
 * they used to be at is worse than none.
 */
export function GuestLinkPanel() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const link = useGuestLink((s) => s.link);
  const problem = useGuestLink((s) => s.problem);
  const publish = useGuestLink((s) => s.publish);
  const takeDown = useGuestLink((s) => s.takeDown);
  const confirm = useConfirm();
  const doc = useKnotworkStore((s) => s.doc);
  const { setSeating } = useWriters();
  const seating = readSeating(doc);
  const website = useSiteLink((s) => Boolean(s.link));
  const onWebsite = readSections(doc.site).some((section) => section.id === "seats" && section.on);
  // The link keeps itself current, so a changed choice reaches guests by itself.
  const roomChoice = (patch: Partial<typeof seating.settings>) =>
    setSeating({ ...seating, settings: { ...seating.settings, ...patch } }, { label: "the guest room view" });
  const [showPlan, setShowPlan] = useState(false);
  const [busy, setBusy] = useState(false);
  const canSend = useCanSend();
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // No accounts on this deployment, so nowhere for a link to live.
  if (!browserClient()) return null;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const url = link ? linkUrl(link, window.location.origin) : null;

  return (
    <Panel title="A link for the guests" id="guest-link">
      <p className="text-xs text-slate">
        Names and table numbers only. No email addresses, no phone numbers, no dietary requirements,
        no notes — and nobody who declined. The key that reads it sits in the link after the{" "}
        <span className="text-charcoal">#</span>, which browsers never send to a server.
      </p>

      {website ? (
        <p className="mt-2 text-xs text-slate">
          {onWebsite ? (
            link ? "Your wedding website has this too, under Find your seat. Guests with the website link need no other." : "Once published, your wedding website will have this too, under Find your seat."
          ) : (
            <>
              <Link href="/website" className="underline">
                Add Find your seat to your website
              </Link>{" "}
              and guests need only the one link.
            </>
          )}
        </p>
      ) : null}

      {weddingId === null ? (
        <NoSignUp className="mt-2 text-sm text-slate" to="publish one that keeps itself up to date as seats change" />
      ) : link === undefined ? (
        <p className="mt-2 text-sm text-slate">Checking for a link…</p>
      ) : link === null ? (
        <div className="mt-2 space-y-2">
          <Check label="Show the room, not just the search" checked={showPlan} onChange={setShowPlan} />
          <Button icon={Link2} tone="primary" disabled={busy} onClick={() => void run(() => publish(showPlan))}>
            Publish a link
          </Button>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex gap-2">
            <input
              readOnly
              value={url ?? ""}
              aria-label="The guest link"
              className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1.5 text-xs text-charcoal"
              onFocus={(event) => event.target.select()}
            />
            {canSend ? <Button onClick={() => void send({ url: url ?? "" }).catch((e: Error) => setSendProblem(e.message))}>Send</Button> : null}
            <Button
              icon={copied ? CheckIcon : Copy}
              onClick={() =>
                void navigator.clipboard.writeText(url ?? "").then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          {sendProblem ? <p role="alert" className="text-xs text-danger">{sendProblem}</p> : null}
          <p role="status" className="text-xs text-slate">
            Updated {new Date(link.publishedAt).toLocaleString()}. It updates itself as seats change.
          </p>
          <Check
            label="Show the room, not just the search"
            checked={link.showPlan}
            onChange={(next) => void run(() => publish(next))}
          />
          {link.showPlan ? (
            <>
              <Check label="Pin the guest's own seat, not only their table" checked={seating.settings.guestRoomMarkSeat} onChange={(guestRoomMarkSeat) => roomChoice({ guestRoomMarkSeat })} />
              <Check label="Fly the room view to the guest's table" checked={seating.settings.guestRoomAnimate} onChange={(guestRoomAnimate) => roomChoice({ guestRoomAnimate })} />
            </>
          ) : null}
          <Button
            icon={Unlink}
            tone="danger"
            disabled={busy}
            onClick={() =>
              void confirm({
                title: "Take the guest link down?",
                body: "Everyone who has it sees “This link is not live” instead. Publishing again makes a new link.",
                action: "Take it down",
                tone: "danger",
              }).then((yes) => (yes ? run(takeDown) : undefined))
            }
          >
            Take it down
          </Button>
        </div>
      )}

      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </Panel>
  );
}
