"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SupplierSheet } from "@/components/suppliers/SupplierSheet";
import { reportError } from "@/lib/sentry/report";
import { COULD_NOT_LOAD, loadBookings } from "@/lib/suppliers/kept";

/** One booked wedding's day, opened with the key the account keeps. A link taken down is not among them. */
export function SupplierDay({ token, charis }: { token: string; charis: boolean }) {
  const [shareKey, setShareKey] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    loadBookings()
      .then((bookings) => {
        const booking = bookings?.find((entry) => entry.token === token);
        if (booking) setShareKey(booking.key);
        else setProblem("This wedding is not among your bookings. Whoever shared it may have taken the link down.");
      })
      .catch((cause: unknown) => {
        reportError(cause, "opening a booked wedding");
        setProblem(COULD_NOT_LOAD);
      });
  }, [token]);

  if (shareKey) return <SupplierSheet token={token} charis={charis} shareKey={shareKey} />;
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center text-slate">
      {problem ? <p role="alert">{problem}</p> : <p>Opening…</p>}
      {problem ? (
        <Link href="/business/supplier" className="underline">
          Your bookings
        </Link>
      ) : null}
    </div>
  );
}
