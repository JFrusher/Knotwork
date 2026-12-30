"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Knotwork } from "@jfrusher/knotwork";
import { readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { reportError } from "@/lib/sentry/report";
import { fingerprint } from "@/lib/documents/fingerprint";
import { guestsByKey } from "./apply";
import { inScope, rsvpForm } from "./form";
import { takesReplies } from "./chase";
import { rsvpUrl, useRsvpLinks } from "./links";
import { liveOrigin } from "@/lib/moved";
import { readRsvp, readSecret } from "./settings";

/** What a reminder needs that only this browser knows: who has answered already, and each household's own link. */
export function useReplies(doc: Knotwork) {
  const links = useRsvpLinks((s) => s.links);
  const answers = useRsvpLinks((s) => s.answers);
  const problem = useRsvpLinks((s) => s.problem);
  const onAccount = useKnotworkStore((s) => s.weddingId !== null);
  // Answer keys take a moment to make. Until they exist nobody can be told apart from someone who has answered.
  // Matching rests on the secret and on who is listed: when either changes, the last match says nothing.
  const source = [readSecret(doc), ...Object.values(readGuests(doc)).map((guest) => `${guest.id} ${guest.rsvpKey ?? ""}`)].join();
  const [matched, setMatched] = useState<{ source: string; byKey: Map<string, Guest> } | null>(null);
  // Kept apart from the link check's failure: one succeeding must not clear the other.
  const [failed, setFailed] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  useEffect(() => {
    let live = true;
    guestsByKey(doc).then(
      (byKey) => {
        if (!live) return;
        setMatched({ source, byKey });
        setFailed(false);
      },
      (cause) => {
        reportError(cause, "making reply links");
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
    // `doc` is read for `source` alone, so an edit elsewhere does not start the matching again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
  const byKey = matched?.source === source ? matched.byKey : null;
  // The links whose published form is this wedding's as it stands: the published copy is what answers a guest.
  const [checked, setChecked] = useState<{ doc: Knotwork; links: typeof links; current: Set<string> } | null>(null);
  useEffect(() => {
    let live = true;
    const settings = readRsvp(doc).links;
    Promise.all(
      (links ?? []).map(async (held) => {
        const entry = settings[held.linkId];
        const same = entry && entry.closesAt === held.closesAt && entry.acceptsLate === held.acceptsLate && fingerprint(await rsvpForm(doc, entry)) === held.fingerprint;
        return same ? [held.linkId] : [];
      }),
    ).then(
      (ids) => {
        if (!live) return;
        setChecked({ doc, links, current: new Set(ids.flat()) });
        setCheckFailed(false);
      },
      (cause) => {
        reportError(cause, "making reply links");
        if (live) setCheckFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [doc, links]);
  const current = checked?.doc === doc && checked.links === links ? checked.current : null;
  const heard = useMemo(() => new Set(answers.filter((a) => a.appliedAt === null).flatMap((a) => byKey?.get(a.responseKey)?.id ?? [])), [answers, byKey]);
  const replyLink = useCallback(
    (members: Guest[]) => {
      // Plus-ones answer through their host, so no link lists them.
      const hosts = members.filter((guest) => !guest.plusOneOf);
      if (hosts.length === 0) return null;
      // The first link that is for everyone named, and can still be answered.
      const link = links?.find((held) => {
        const settings = readRsvp(doc).links[held.linkId];
        return current?.has(held.linkId) && settings && takesReplies(settings) && hosts.every((guest) => inScope(guest, settings.scope));
      });
      if (!link) return null;
      const household = hosts[0]!.familyId;
      const person = household ? undefined : [...(byKey ?? [])].find(([, guest]) => guest.id === hosts[0]!.id)?.[0];
      return household || person ? rsvpUrl(link, liveOrigin(), household ? { household } : { person }) : null;
    },
    [links, doc, byKey, current],
  );
  // Null once a reminder can be trusted; else what to say instead of offering one.
  const wait = failed || checkFailed ? "Who has replied could not be worked out. Reload the page to try again." : byKey && current && !(onAccount && links === undefined) ? null : (problem ?? "Checking who has replied…");
  return { heard, replyLink, wait };
}
