"use client";

import { useEffect } from "react";
import { acceptAnswers, openAnswers } from "@/lib/rsvp/inbox";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRepublish } from "@/lib/share/useRepublish";
import { reportError } from "@/lib/sentry/report";

/** After the last edit, so an evening on the guest list republishes a few times, not hundreds. */
const REPUBLISH_DELAY_MS = 3000;

/** How often new answers are looked for, while the page is on screen and there are links. */
const ANSWERS_MS = 60_000;

let applying = false;

/** Answers that go straight in, on links set to: a named guest's first answer, and nothing else. */
async function applyStraight(): Promise<void> {
  const { links, answers } = useRsvpLinks.getState();
  if (applying || !links?.length || answers.length === 0) return;
  applying = true;
  try {
    const { items } = await openAnswers(useKnotworkStore.getState().doc, links, answers);
    await acceptAnswers(items.filter((item) => item.straight));
  } catch (cause) {
    reportError(cause, "putting replies in the guest list");
    useRsvpLinks.setState({ problem: cause instanceof Error ? cause.message : String(cause) });
  } finally {
    applying = false;
  }
}

/** Keeps RSVP links current from whichever page is open, and looks for new answers. */
export function RsvpLinkKeeper() {
  const republish = useRepublish(useRsvpLinks);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const load = useRsvpLinks((s) => s.load);

  useEffect(() => {
    if (!weddingId) return;
    // Once on opening, too: a link published by older code is brought up to date without waiting for an edit.
    void load(weddingId).then(republish);
    const timer = setInterval(() => {
      // Not yet loaded (the first read failed) is tried again too; a loaded empty list is left alone.
      const { links } = useRsvpLinks.getState();
      if (document.visibilityState === "visible" && (links === undefined || links.length > 0)) void load(weddingId);
    }, ANSWERS_MS);
    return () => clearInterval(timer);
  }, [weddingId, load, republish]);

  useEffect(() => useRsvpLinks.subscribe((state, prev) => state.answers !== prev.answers && void applyStraight()), []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useKnotworkStore.subscribe((state, prev) => {
      // None known to this device is asked about too: a partner may have published since it last looked.
      if (state.doc === prev.doc || !useRsvpLinks.getState().weddingId) return;
      clearTimeout(timer);
      timer = setTimeout(republish, REPUBLISH_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [republish]);

  return null;
}
