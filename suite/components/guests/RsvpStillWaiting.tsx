"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { guestName } from "@/lib/model/slices";
import { stillToReply, type Waiting } from "@/lib/rsvp/chase";
import { rsvpUrl, useRsvpLinks } from "@/lib/rsvp/links";
import type { RsvpLinkSettings } from "@/lib/rsvp/settings";
import type { RsvpLink } from "@/lib/rsvp/store";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { CopyButton } from "./CopyButton";

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** Who this link is for and has not replied, with a reminder ready to paste for each. Nothing is sent from here. */
export function RsvpStillWaiting({ settings, link }: { settings: RsvpLinkSettings; link: RsvpLink }) {
  const doc = useKnotworkStore((s) => s.doc);
  const answers = useRsvpLinks((s) => s.answers);
  const [rows, setRows] = useState<Waiting[]>([]);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let live = true;
    const unapplied = answers.filter((a) => a.appliedAt === null).map((a) => a.responseKey);
    void stillToReply(doc, settings.scope, unapplied).then((next) => live && setRows(next));
    return () => {
      live = false;
    };
  }, [doc, answers, settings.scope]);

  const count = rows.reduce((sum, row) => sum + row.guests.length, 0);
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
