"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Empty } from "@/components/ui/controls";
import { longDate } from "@/lib/dates";
import { reportError } from "@/lib/sentry/report";
import { COULD_NOT_LOAD, loadBookings, type Booking } from "@/lib/suppliers/kept";

type State = { status: "loading" } | { status: "ready"; bookings: Booking[] } | { status: "signed-out" } | { status: "failed"; message: string };

/** The weddings a business has kept. `business`: shown on the business side, where a wedding opens in its frame. */
export function Booked({ business = false }: { business?: boolean }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    loadBookings()
      .then((bookings) => setState(bookings ? { status: "ready", bookings } : { status: "signed-out" }))
      .catch((cause: unknown) => {
        reportError(cause, "loading kept supplier links");
        setState({ status: "failed", message: COULD_NOT_LOAD });
      });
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
                    <a href={business ? `/business/supplier/weddings/${token}` : `/supplier/${token}#k=${key}`} className="font-display text-xl text-charcoal underline">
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
