"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * Picking something small, anchored to the button that opened it.
 *
 * A disclosure — a button that shows and hides a panel — rather than an ARIA
 * menu: what goes in one here is links, and a list of links is navigation,
 * which a screen reader already knows how to read. A menu role would promise
 * arrow-key handling that links do not need.
 *
 * It closes on Escape (handing focus back to its button), on a click or a Tab
 * outside it, and on following a link inside it — the page may not change on a
 * link to where you already are, and the panel should not outlive the choice.
 */
export function Popover({
  label,
  buttonClassName,
  align = "start",
  children,
}: {
  label: ReactNode;
  buttonClassName: string;
  /** "screen" hangs a list from the header at a phone's left edge, where one beside its button would run off. */
  align?: "start" | "end" | "screen";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className={align === "screen" ? "sm:relative" : "relative"}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((was) => !was)}
        className={buttonClassName}
      >
        {label}
      </button>
      <div
        id={panel}
        hidden={!open}
        onClick={(event) => {
          const target = event.target as Element;
          if (target.closest("a")) setOpen(false);
          // A button that opens a dialog: focus goes back to our button first, so the dialog returns it there.
          if (target.closest("[data-closes]")) {
            setOpen(false);
            button.current?.focus();
          }
        }}
        className={`absolute top-full z-50 mt-2 w-64 rounded-lg border border-charcoal/10 bg-parchment p-2 shadow-lg ${
          align === "end" ? "right-0" : align === "start" ? "left-0" : "left-2 sm:left-0"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
