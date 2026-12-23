"use client";

import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { send, useCanSend } from "@/lib/share/send";

/** Copies text and says so; a refused copy says that instead. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const canSend = useCanSend();
  const [unsent, setUnsent] = useState<string | null>(null);
  return (
    <>
      {canSend ? <Button onClick={() => void send(/^https?:\/\/\S+$/.test(text) ? { url: text } : { text }).catch((e: Error) => setUnsent(e.message))}>{label.replace("Copy", "Send").replace(" again", "")}</Button> : null}
      <Button
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => {
              setState("copied");
              setTimeout(() => setState("idle"), 1500);
            },
            () => setState("failed"),
          )
        }
      >
        {state === "copied" ? "Copied" : label}
      </Button>
      {unsent ? <span role="alert" className="text-xs text-danger">{unsent}</span> : null}
      {state === "failed" ? <span role="alert" className="text-xs text-danger">
          Could not copy. Select it and copy it yourself: <span className="block break-all select-all text-charcoal">{text}</span>
        </span> : null}
    </>
  );
}
