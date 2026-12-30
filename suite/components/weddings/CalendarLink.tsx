"use client";

import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { liveOrigin } from "@/lib/moved";

async function ask(account: string, method: "GET" | "POST" | "DELETE"): Promise<string | null> {
  const response = await fetch(`/api/planner/calendar?account=${encodeURIComponent(account)}`, { method });
  const reply = (await response.json().catch(() => null)) as { token?: string | null; error?: string } | null;
  if (!response.ok) throw new Error(reply?.error ?? "Your calendar link could not be read.");
  return reply?.token ?? null;
}

/** The planner's dates in their own calendar, by a private link it subscribes to. */
export function CalendarLink({ account }: { account: string }) {
  /** Undefined until the panel has been opened and the link read. */
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const change = (method: "GET" | "POST" | "DELETE") =>
    run(async () => {
      setToken(await ask(account, method));
      setCopied(false);
    });

  const link = token ? `${liveOrigin()}/api/calendar/${token}` : null;

  return (
    <section aria-label="Your calendar">
      <h2 className="mb-2 font-display text-xl text-charcoal">Your calendar</h2>
      {token === undefined ? (
        <Button disabled={busy} onClick={() => void change("GET")}>
          Add your dates to your calendar
        </Button>
      ) : link === null ? (
        <>
          <p className="text-sm text-slate">
            Wedding dates, enquiries, fees due and to-dos, in your phone or laptop calendar. Anyone with the link can see them.
          </p>
          <div className="mt-2">
            <Button disabled={busy} onClick={() => void change("POST")}>
              Make my calendar link
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-slate">
            Keep this link to yourself. In Google Calendar, add it under Other calendars, From URL. Calendars can take hours to show a change.
          </p>
          <p className="mt-2 break-all text-sm text-charcoal">{link}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a href={link.replace(/^https?:/, "webcal:")} className="inline-flex min-h-11 items-center text-sm text-charcoal underline">
              Open in your calendar app
            </a>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                })
              }
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button disabled={busy} onClick={() => void change("DELETE")}>
              Stop this link
            </Button>
          </div>
        </>
      )}
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
