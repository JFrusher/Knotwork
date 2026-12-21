"use client";

import { useState } from "react";
import { qrPath } from "@/apps/stationery/core/template/qr";
import { Button } from "@/components/ui/controls";
import { readSeating } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { rsvpUrl } from "@/lib/rsvp/links";
import type { RsvpLinkSettings } from "@/lib/rsvp/settings";
import type { RsvpLink } from "@/lib/rsvp/store";

/** Copies text and says so; a refused copy says that instead. */
function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <>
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
      {state === "failed" ? <span role="alert" className="text-xs text-danger">Could not copy. Select it and copy it yourself.</span> : null}
    </>
  );
}

/** One live link: where it goes, who it is for, and a personal link for each household on the list. */
export function RsvpLinkCard({ settings, link, onChange, onTakeDown }: { settings: RsvpLinkSettings; link: RsvpLink; onChange: () => void; onTakeDown: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const guests = useKnotworkStore((s) => s.doc.guests);
  const origin = window.location.origin;
  const url = rsvpUrl(link, origin);
  const { families } = readSeating(doc);
  // Households with someone on the list. A household outside this link's scope opens to nobody, so the link is the couple's to match.
  const households = Object.values(families).filter((f) => Object.values(guests as Record<string, { familyId?: string | null; plusOneOf?: string | null }>).some((g) => g.familyId === f.id && !g.plusOneOf));
  const [showHouseholds, setShowHouseholds] = useState(false);
  const message = (name: string, personal: string) => `Hi ${name}, please let us know if you can make it: ${personal}`;

  return (
    <div className="space-y-3 rounded border border-charcoal/10 p-3 text-sm">
      <p className="font-medium text-charcoal">{settings.name || "RSVP link"}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={url} aria-label={`${settings.name || "RSVP"} link`} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-xs" />
        <CopyButton text={url} />
      </div>
      <QrCode url={url} />
      <p className="text-xs text-slate">
        {settings.closesAt ? `Replies close ${new Date(settings.closesAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}${settings.acceptsLate ? ", then are kept marked late" : ""}.` : "No reply-by date."}
      </p>
      {households.length > 0 ? (
        <div>
          <Button onClick={() => setShowHouseholds(!showHouseholds)}>{showHouseholds ? "Hide household links" : "Personal links for each household"}</Button>
          {showHouseholds ? (
            <ul className="mt-2 divide-y divide-charcoal/10">
              {households.map((family) => {
                const personal = rsvpUrl(link, origin, { household: family.id });
                return (
                  <li key={family.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="text-charcoal">{family.name}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <CopyButton text={personal} label="Copy link" />
                      <CopyButton text={message(family.name, personal)} label="Copy message" />
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {showHouseholds ? <p className="mt-2 text-xs text-slate">These open straight to that household’s people. Anyone with the main link can still find anyone by name; a household link only saves them the search.</p> : null}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button onClick={onChange}>Change my answers</Button>
        <Button tone="danger" onClick={onTakeDown}>Take it down</Button>
      </div>
    </div>
  );
}

/** The link as a code to scan, for a card or a screen; drawn here, nothing is sent anywhere. */
function QrCode({ url }: { url: string }) {
  const { pathD, view } = qrPath(url);
  return (
    <svg role="img" aria-label="QR code for the RSVP link" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-32 rounded bg-white">
      <path d={pathD} fill="#000" />
    </svg>
  );
}
