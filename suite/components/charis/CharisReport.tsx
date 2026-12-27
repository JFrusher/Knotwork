"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { FeedbackForm } from "@/components/shell/FeedbackButton";

/** Under Charis's latest answer: the feedback box, already about her. Its own dialog, so it works in the Binder too. */
export function CharisReport({ onOpen }: { onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          // A live mic would send a new question and take this box away, typed words and all.
          onOpen();
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center text-xs text-slate underline underline-offset-2 hover:text-charcoal"
      >
        Not what you wanted? Tell us
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} labelledBy="feedback-title" width="max-w-md">
        <FeedbackForm onDone={() => setOpen(false)} heading="What should Charis have done?" firstTopic="charis" />
      </Dialog>
    </>
  );
}
