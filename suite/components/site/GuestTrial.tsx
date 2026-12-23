"use client";

import { useEffect, useMemo, useState } from "react";
import { SiteReplyTrial, type Opened } from "@/components/rsvp/RsvpPage";
import { SeatSearch } from "@/components/share/FindMySeat";
import { Check } from "@/components/ui/controls";
import { rsvpForm } from "@/lib/rsvp/form";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { readRsvp } from "@/lib/rsvp/settings";
import { reportError } from "@/lib/sentry/report";
import { guestView, useGuestLink } from "@/lib/share/guestLink";
import { replyLink, siteSnapshot } from "@/lib/site/snapshot";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { SeatsOnDay } from "./SeatsOnDay";
import { SitePage, SiteReplySheet, SiteSeatsSheet } from "./SitePage";

/**
 * The website as a guest gets it, to try before and after publishing: the same
 * snapshot that would be published, with the reply form and seat finder built
 * here from the wedding. Nothing is sent or saved.
 */
export function GuestTrial({ photo }: { photo: string | null }) {
  const doc = useKnotworkStore((s) => s.doc);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [onTheDay, setOnTheDay] = useState(false);
  const links = useRsvpLinks((s) => s.links);
  // The store keeps the last wedding's link until this one's is read.
  const seatLink = useGuestLink((s) => (s.weddingId === weddingId ? s.link : null)) ?? null;
  const reply = links ? replyLink(doc, links) : null;
  const view = useMemo(() => siteSnapshot(doc, reply, seatLink), [doc, reply, seatLink]);
  const seats = useMemo(() => (view.seats && seatLink ? guestView(doc, seatLink.showPlan).snapshot : null), [doc, view, seatLink]);

  return (
    <>
      {view.seats?.onDay ? (
        <div className="mb-3">
          <Check label="Show it as it will be on the wedding day" checked={onTheDay} onChange={setOnTheDay} />
        </div>
      ) : null}
      <div className="border border-charcoal/15">
        <SitePage
          view={view}
          photo={photo}
          reply={reply ? <SiteReplySheet><TrialReply linkId={reply.linkId} /></SiteReplySheet> : null}
          seats={
            seats ? (
              <SiteSeatsSheet>
                <SeatsOnDay onDay={view.seats!.onDay && !onTheDay} date={view.date} words={view.words}>
                  <SeatSearch snapshot={seats} embedded />
                </SeatsOnDay>
              </SiteSeatsSheet>
            ) : null
          }
          // Nothing to edit; passing it keeps the headings under the page's own.
          controls={() => null}
          trial
        />
      </div>
    </>
  );
}

function TrialReply({ linkId }: { linkId: string }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const settings = readRsvp(doc).links[linkId];
        if (!settings) throw new Error("This reply form is no longer in your settings. Check it in Guests.");
        const form = await rsvpForm(doc, settings);
        // As the server decides it (`read_rsvp_link`).
        const past = form.closesAt !== null && Date.parse(form.closesAt) < Date.now();
        if (live) setOpened({ form, closed: past && !form.acceptsLate, late: past && form.acceptsLate });
      } catch (cause) {
        reportError(cause, "trying the reply form");
        if (live) setProblem(cause instanceof Error ? cause.message : String(cause));
      }
    })();
    return () => {
      live = false;
    };
  }, [doc, linkId]);

  if (problem) return <p role="alert" className="text-charcoal">{problem}</p>;
  if (!opened) return <p className="text-slate">Opening…</p>;
  return <SiteReplyTrial opened={opened} />;
}
