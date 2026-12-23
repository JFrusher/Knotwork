"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { guestName } from "@/lib/model/slices";
import { stillToReply, type Waiting } from "@/lib/rsvp/chase";
import { rsvpUrl, useRsvpLinks } from "@/lib/rsvp/links";
import type { RsvpLinkSettings } from "@/lib/rsvp/settings";
import type { RsvpLink } from "@/lib/rsvp/store";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { CopyButton } from "./CopyButton";

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** Who this link is for and has not replied, with a reminder ready to paste for each. Nothing is sent from here. */
export function RsvpStillWaiting({ settings, link }: { settings: RsvpLinkSettings; link: RsvpLink }) {
  const doc = useKnotworkStore((s) => s.doc);
  const answers = useRsvpLinks((s) => s.answers);
  const [rows, setRows] = useState<Waiting[]>([]);
  const [show, setShow] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const unapplied = answers.filter((a) => a.appliedAt === null).map((a) => a.responseKey);
    // Nobody to remind through a link with no list (an answer cannot be matched to a guest), or one that has stopped taking replies.
    const closed = settings.closesAt !== null && Date.parse(settings.closesAt) < Date.now() && !settings.acceptsLate;
    const none = settings.mode === "open" || closed;
    (none ? Promise.resolve([]) : stillToReply(doc, settings.scope, unapplied)).then(
      (next) => live && setRows(next),
      (cause) => {
        reportError(cause, "working out who has not replied");
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [doc, answers, settings]);

  const count = rows.reduce((sum, row) => sum + row.guests.length, 0);
  if (failed) return <p role="alert" className="text-danger">Who has not replied could not be worked out. Reload the page to try again.</p>;
  if (count === 0) return null;
  return (
    <div>
      <Button onClick={() => setShow(!show)}>{show ? "Hide who hasn’t replied" : `Still to reply: ${count}`}</Button>
      {show ? (
        <ul className="mt-2 divide-y divide-charcoal/10">
          {rows.map((row) => {
            const url = rsvpUrl(link, window.location.origin, row.household ? { household: row.household } : row.person ? { person: row.person } : {});
            const hello = listOf(row.guests.map((g) => g.firstName || guestName(g)));
            return (
              <li key={row.household ?? row.guests[0]!.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span className="text-charcoal">{listOf(row.guests.map(guestName))}</span>
                <CopyButton text={`Hi ${hello}, we haven’t had your reply yet. Please let us know if you can make it: ${url}`} label="Copy reminder" />
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
