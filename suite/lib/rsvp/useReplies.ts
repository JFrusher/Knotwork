"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Knotwork } from "@jfrusher/knotwork";
import { readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { reportError } from "@/lib/sentry/report";
import { guestsByKey } from "./apply";
import { inScope } from "./form";
import { takesReplies } from "./chase";
import { rsvpUrl, useRsvpLinks } from "./links";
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
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    guestsByKey(doc).then(
      (byKey) => live && setMatched({ source, byKey }),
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
  const heard = useMemo(() => new Set(answers.filter((a) => a.appliedAt === null).flatMap((a) => byKey?.get(a.responseKey)?.id ?? [])), [answers, byKey]);
  const replyLink = useCallback(
    (members: Guest[]) => {
      // The first link that is for everyone named, and can still be answered.
      const link = links?.find((held) => {
        const settings = readRsvp(doc).links[held.linkId];
        // The published copy can be behind the settings, and it is the one that answers a guest.
        return settings && takesReplies(settings) && takesReplies({ ...settings, closesAt: held.closesAt, acceptsLate: held.acceptsLate }) && members.every((guest) => inScope(guest, settings.scope));
      });
      if (!link) return null;
      const household = members[0]!.familyId;
      const person = household ? undefined : [...(byKey ?? [])].find(([, guest]) => guest.id === members[0]!.id)?.[0];
      return household || person ? rsvpUrl(link, window.location.origin, household ? { household } : { person }) : null;
    },
    [links, doc, byKey],
  );
  // Null once a reminder can be trusted; else what to say instead of offering one.
  const wait = failed ? "Who has replied could not be worked out. Reload the page to try again." : byKey && !(onAccount && links === undefined) ? null : (problem ?? "Checking who has replied…");
  return { heard, replyLink, wait };
}
