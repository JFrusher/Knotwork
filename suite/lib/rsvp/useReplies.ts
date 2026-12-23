"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Knotwork } from "@jfrusher/knotwork";
import type { Guest } from "@/lib/model/types";
import { reportError } from "@/lib/sentry/report";
import { guestsByKey } from "./apply";
import { inScope } from "./form";
import { takesReplies } from "./chase";
import { rsvpUrl, useRsvpLinks } from "./links";
import { readRsvp } from "./settings";

/** What a reminder needs that only this browser knows: who has answered already, and each household's own link. */
export function useReplies(doc: Knotwork) {
  const links = useRsvpLinks((s) => s.links);
  const answers = useRsvpLinks((s) => s.answers);
  // Answer keys take a moment to make. A guest on their own has no link until theirs exists.
  const [byKey, setByKey] = useState<Map<string, Guest>>(new Map());
  useEffect(() => {
    let live = true;
    guestsByKey(doc).then(
      (next) => live && setByKey(next),
      (cause) => reportError(cause, "making reply links"),
    );
    return () => {
      live = false;
    };
  }, [doc]);
  const heard = useMemo(() => new Set(answers.filter((a) => a.appliedAt === null).flatMap((a) => byKey.get(a.responseKey)?.id ?? [])), [answers, byKey]);
  const replyLink = useCallback(
    (members: Guest[]) => {
      // The first link that is for everyone named, and can still be answered.
      const link = links?.find((held) => {
        const settings = readRsvp(doc).links[held.linkId];
        return settings && takesReplies(settings) && members.every((guest) => inScope(guest, settings.scope));
      });
      if (!link) return null;
      const household = members[0]!.familyId;
      const person = household ? undefined : [...byKey].find(([, guest]) => guest.id === members[0]!.id)?.[0];
      return household || person ? rsvpUrl(link, window.location.origin, household ? { household } : { person }) : null;
    },
    [links, doc, byKey],
  );
  return { heard, replyLink };
}
