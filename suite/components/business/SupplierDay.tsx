"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { SupplierSheet } from "@/components/suppliers/SupplierSheet";
import { reportError } from "@/lib/sentry/report";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { loadBookings } from "@/lib/suppliers/kept";

/** One booked wedding's day, opened with the key the account keeps. A link taken down is not among them. */
export function SupplierDay({ token, charis, home = "/business/supplier", above }: { token: string; charis: boolean; home?: string; above?: (sheet: CallSheet) => ReactNode }) {
  const [shareKey, setShareKey] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    loadBookings()
      .then((bookings) => {
        // Signed out since the server drew the page.
        if (!bookings) return setSignedOut(true);
        const booking = bookings.find((entry) => entry.token === token);
        if (booking) setShareKey(booking.key);
        else setProblem("This wedding is not among your bookings. Whoever shared it may have taken the link down.");
      })
      .catch((cause: unknown) => {
        reportError(cause, "opening a booked wedding");
        setProblem((cause as Error).message);
      });
  }, [token]);

  if (signedOut) return <SignInPrompt />;
  if (shareKey) return <SupplierSheet token={token} charis={charis} shareKey={shareKey} above={above} />;
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center text-slate">
      <h1 className="mb-3 text-2xl text-charcoal">Your day</h1>
      {problem ? (
        <>
          <p role="alert">{problem}</p>
          <Link href={home} className="underline">
            Your bookings
          </Link>
        </>
      ) : (
        <p>Opening…</p>
      )}
    </div>
  );
}
