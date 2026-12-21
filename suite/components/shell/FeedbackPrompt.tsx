"use client";

import { useEffect } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useFeedbackAsk } from "@/lib/feedback/ask";
import { FeedbackForm } from "./FeedbackButton";

/** A save that is still failing after this long is a problem, not a blip. */
const SAVE_FAILING_MS = 5000;

/**
 * The feedback box, opened for the person when something has gone wrong: a
 * save that keeps failing here, a sign-in that is slow or refused on the
 * login page (which asks through `useFeedbackAsk`).
 */
export function FeedbackPrompt() {
  const asking = useFeedbackAsk((s) => s.asking);
  const ask = useFeedbackAsk((s) => s.ask);
  const close = useFeedbackAsk((s) => s.close);
  const saveFailing = useKnotworkStore((s) => s.cloudStatus === "error");

  useEffect(() => {
    if (!saveFailing) return;
    const timer = setTimeout(() => ask("save-failed"), SAVE_FAILING_MS);
    return () => clearTimeout(timer);
  }, [saveFailing, ask]);

  return (
    <Dialog open={asking !== null} onClose={close} labelledBy="feedback-title" width="max-w-md">
      {asking ? <FeedbackForm onDone={close} heading={asking.heading} firstTopic={asking.topic} /> : null}
    </Dialog>
  );
}
