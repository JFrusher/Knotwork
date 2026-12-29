"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Send } from "lucide-react";
import { CopyButton } from "@/components/guests/CopyButton";
import { HouseholdLinks } from "@/components/guests/RsvpLinkCard";
import { LinkQrCode } from "@/components/guests/LinkQrCode";
import { NoSignUp } from "@/components/shell/NoSignUp";
import { useConfirm } from "@/components/ui/Confirm";
import { Button } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { longDate, siteRunsOut } from "@/lib/dates";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { siteUrl, useSiteLink } from "@/lib/site/link";
import { saveState } from "@/lib/store/saveState";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useWords } from "@/lib/words/useWords";
import { useShallow } from "zustand/shallow";

export const SEND_ID = "send-to-guests";

/** Publish the website, and then its link: copied, scanned, sent to a household, or taken down. */
export function SiteShare() {
  const title = useId();
  return (
    <section id={SEND_ID} tabIndex={-1} aria-labelledby={title} className="my-4 scroll-mt-20 rounded border border-charcoal/15 p-4 text-sm">
      <h2 id={title} className="mb-2 text-lg text-charcoal">
        Send it to your guests
      </h2>
      <Share />
    </section>
  );
}

function Share() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const date = useKnotworkStore((s) => s.doc.event.date);
  // A font or picture still to upload does not hold back what guests see of the wedding.
  const saved = useKnotworkStore(
    useShallow((s) => saveState({ status: s.status, error: s.error, saveError: s.saveError, savedAt: s.savedAt, cloudStatus: s.cloudStatus, cloudError: s.cloudError, assetsUnsent: false })),
  );
  const link = useSiteLink((s) => s.link);
  const problem = useSiteLink((s) => s.problem);
  const replies = useRsvpLinks((s) => (s.links?.length ?? 0) > 0);
  const words = useWords();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  if (!browserClient()) return <p className="text-slate">Sending your website needs accounts, which this deployment does not have.</p>;
  if (weddingId === null) return <NoSignUp className="text-slate" to="send your website to your guests" />;
  const failure = problem ? <p role="alert" className="text-danger">{problem}</p> : null;
  if (link === undefined) {
    return problem ? (
      <div className="space-y-3">
        {failure}
        <Button onClick={() => void useSiteLink.getState().load(weddingId)}>Try again</Button>
      </div>
    ) : (
      <p className="text-slate">Loading…</p>
    );
  }

  // The link lives by the date the account holds, so a wedding not reaching the account, or long past, would hand out a dead one.
  const blocked =
    saved.tone === "warn" || saved.tone === "danger" ? (
      <p role="alert" className="text-danger">
        Your wedding is not saving to your account, so guests may not be able to open your website. {saved.detail} Press the warning at the top of the page to put it right.
      </p>
    ) : siteRunsOut(date) ? (
      <p role="alert" className="text-danger">
        Your wedding date is {longDate(date, words)}. A website closes a month after the day, so guests cannot open it.{" "}
        <Link href="/settings?tab=wedding" className="underline">
          Change the date in Settings
        </Link>{" "}
        if it is wrong.
      </p>
    ) : null;

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };

  if (link === null) {
    return (
      <div className="space-y-3">
        <p className="text-slate">Guests see nothing until you publish. Then you get one private link to send. Only people with the link can open it, and it closes a month after your wedding.</p>
        {replies ? null : <p className="text-slate">You have no reply form yet, so the site will not ask who is coming. You can add one later from Guests, and it will appear here by itself.</p>}
        {blocked}
        {failure}
        <Button tone="primary" icon={Send} disabled={busy || blocked !== null} onClick={() => void act(useSiteLink.getState().publish)}>
          {busy ? "Publishing…" : "Publish"}
        </Button>
      </div>
    );
  }

  const { origin } = window.location;
  const url = siteUrl(link, origin);
  const takeDown = async () => {
    const yes = await confirm({
      title: "Take your website down?",
      body: "Every copy of the link stops working, including seat codes printed from Stationery that open your website. Publishing again makes a new one. Your words and design stay here.",
      action: "Take it down",
      tone: "danger",
    });
    if (yes) await act(useSiteLink.getState().takeDown);
  };
  return (
    <div className="space-y-3">
      <p className="text-slate">Your website is live. What you change here reaches it a few seconds later.</p>
      {blocked}
      {failure}
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={url} aria-label="Website link" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 basis-60 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-xs" />
        <CopyButton text={url} />
        <a href={url} target="_blank" rel="noreferrer" className="text-slate underline hover:text-charcoal">
          See it as a guest
        </a>
      </div>
      <LinkQrCode url={url} name="Wedding website" />
      {replies ? <HouseholdLinks urlOf={(household) => siteUrl(link, origin, { household })}>
        <p className="mt-2 text-xs text-slate">Each opens the whole site, with that household’s names ready in the reply form.</p>
      </HouseholdLinks> : null}
      <Button tone="danger" disabled={busy} onClick={() => void takeDown()}>
        Take it down
      </Button>
    </div>
  );
}
