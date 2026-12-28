"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Empty } from "@/components/ui/controls";
import { longDate } from "@/lib/dates";
import { reportError } from "@/lib/sentry/report";
import { importShareKey, unseal } from "@/lib/share/crypto";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import type { KeptSheet } from "@/lib/suppliers/store";

type Booking = { token: string; key: string; sheet: CallSheet | null; changed: boolean };
type State = { status: "loading" } | { status: "ready"; bookings: Booking[] } | { status: "signed-out" } | { status: "failed"; message: string };

const COULD_NOT = "Your bookings could not be loaded. Try again in a moment.";

/** A link as a row: its sheet opened here in the browser, or null if it will not open. */
async function open(link: KeptSheet): Promise<Booking> {
  const changed = link.confirmedAt !== null && Date.parse(link.publishedAt) > Date.parse(link.confirmedAt);
  try {
    const sheet = (await unseal(await importShareKey(link.key), link)) as CallSheet;
    // Sealed by whoever shared it: anything that is not text where text is drawn would take the whole list down.
    if (![sheet?.wedding?.date, sheet?.wedding?.names, sheet?.wedding?.venue, sheet?.supplier].every((part) => typeof part === "string")) throw new Error("not a call sheet");
    return { token: link.token, key: link.key, sheet, changed };
  } catch (cause) {
    reportError(cause, "opening a kept supplier link");
    return { token: link.token, key: link.key, sheet: null, changed };
  }
}

/** The weddings a business has kept, each opened here in the browser from its sealed sheet. */
export function Booked() {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/suppliers/kept");
        if (response.status === 401) return setState({ status: "signed-out" });
        const body = (await response.json()) as { links?: KeptSheet[]; error?: string };
        if (!response.ok || !body.links) return setState({ status: "failed", message: body.error ?? COULD_NOT });
        // One at a time: anyone can share a link with any address, and one that does not open must not hide the rest.
        const bookings = await Promise.all(body.links.map((link) => open(link)));
        bookings.sort((a, b) => (a.sheet?.wedding.date ?? "").localeCompare(b.sheet?.wedding.date ?? ""));
        setState({ status: "ready", bookings });
      } catch (cause) {
        reportError(cause, "loading kept supplier links");
        setState({ status: "failed", message: COULD_NOT });
      }
    })();
  }, []);

  const remove = async (token: string) => {
    const response = await fetch("/api/suppliers/kept", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => null);
    if (!response?.ok) return setState({ status: "failed", message: "That was not removed. Reload and try again." });
    setState((held) => (held.status === "ready" ? { ...held, bookings: held.bookings.filter((b) => b.token !== token) } : held));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-3xl text-charcoal">Your bookings</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate">The weddings couples have shared with you. Each one stays up to date.</p>
      {state.status === "loading" ? (
        <p className="mt-8 text-sm text-slate">Loading…</p>
      ) : state.status === "failed" ? (
        <p role="alert" className="mt-8 text-sm text-danger">
          {state.message}
        </p>
      ) : state.status === "signed-out" ? (
        <div className="mt-8">
          <Empty>
            Your bookings are kept on your account.{" "}
            <Link href="/login?next=%2Fbooked" className="underline">
              Sign in
            </Link>{" "}
            to see them.
          </Empty>
        </div>
      ) : state.bookings.length === 0 ? (
        <div className="mt-8">
          <Empty>Nothing kept yet. Open the link a couple sent you and press Keep this wedding.</Empty>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-charcoal/10">
          {state.bookings.map(({ token, key, sheet, changed }) => {
            const name = sheet ? sheet.wedding.names || "The wedding" : "A link that will not open";
            return (
              <li key={token} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span>
                  {sheet ? (
                    <a href={`/supplier/${token}#k=${key}`} className="font-display text-xl text-charcoal underline">
                      {name}
                    </a>
                  ) : (
                    <span className="font-display text-xl text-charcoal">{name}</span>
                  )}
                  {sheet ? (
                    <span className="block text-sm text-slate">
                      {[sheet.wedding.date ? longDate(sheet.wedding.date) : "", sheet.wedding.venue, `as ${sheet.supplier}`].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                  {changed ? <span className="block text-sm text-charcoal">Changed since you confirmed it.</span> : null}
                </span>
                <Button onClick={() => void remove(token)}>
                  Remove<span className="sr-only"> {name} from your bookings</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
