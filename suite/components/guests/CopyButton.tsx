"use client";

import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { send, useCanSend } from "@/lib/share/send";

/** Copies text and says so; a refused copy says that instead. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const canSend = useCanSend();
  return (
    <>
      {canSend ? <Button onClick={() => send(/^https?:\/\/\S+$/.test(text) ? { url: text } : { text })}>{label.replace("Copy", "Send").replace(" again", "")}</Button> : null}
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
      {state === "failed" ? <span role="alert" className="text-xs text-danger">
          Could not copy. Select it and copy it yourself: <span className="block break-all select-all text-charcoal">{text}</span>
        </span> : null}
    </>
  );
}
