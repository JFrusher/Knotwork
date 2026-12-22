"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { readGuests, readSeating } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { rsvpUrl } from "@/lib/rsvp/links";
import type { RsvpLinkSettings } from "@/lib/rsvp/settings";
import type { RsvpLink } from "@/lib/rsvp/store";
import { LinkQrCode } from "./LinkQrCode";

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
  const origin = window.location.origin;
  const url = rsvpUrl(link, origin);
  const { families } = readSeating(doc);
  // Households with someone on the list. A household outside this link's scope opens to nobody, so the link is the couple's to match.
  const households = Object.values(families).filter((f) => Object.values(readGuests(doc)).some((g) => g.familyId === f.id && !g.plusOneOf));
  const [showHouseholds, setShowHouseholds] = useState(false);
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const message = (name: string, personal: string) => `Hi ${name}, please let us know if you can make it: ${personal}`;

  return (
    <div className="space-y-3 rounded border border-charcoal/10 p-3 text-sm">
      <p className="font-medium text-charcoal">{settings.name || "RSVP link"}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={url} aria-label={`${settings.name || "RSVP"} link`} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-xs" />
        <CopyButton text={url} />
      </div>
      <LinkQrCode url={url} name={settings.name || "RSVP"} />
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
                      <Button onClick={() => setCodeFor(codeFor === family.id ? null : family.id)}>{codeFor === family.id ? "Hide QR code" : "QR code"}</Button>
                    </span>
                    {codeFor === family.id ? <div className="w-full pb-1"><LinkQrCode url={personal} name={family.name} /></div> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {showHouseholds ? (
            <p className="mt-2 text-xs text-slate">
              <Link href="/stationery?piece=invitation-household" className="underline">Print an invitation for each household</Link>, with its code already on it.
            </p>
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
