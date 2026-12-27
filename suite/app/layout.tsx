import type { Metadata } from "next";
import { Lato, Marcellus } from "next/font/google";
import { MovedRedirect } from "@/components/shell/MovedRedirect";
import { PageCounts } from "@/components/shell/PageCounts";
import { Season } from "@/components/shell/Season";
import { ReportUnhandled } from "@/components/shell/ReportUnhandled";
import { Speed } from "@/components/shell/Speed";
import { onVercel, siteUrl } from "@/lib/env";
import "./globals.css";
// Before any tool's own stylesheet: each of those maps its vocabulary onto the
// values decided here, so these have to exist by the time they are read.
import "@/lib/design/tokens.css";

// Self-hosted at build time — no runtime request leaves the browser, which is
// the whole premise of these tools.
const marcellus = Marcellus({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-marcellus",
});
const lato = Lato({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-lato",
});

const description =
  "Free wedding planning tools that agree with each other: guests, seating chart, place cards, the day's timeline and more. Open source, no account needed.";

export const metadata: Metadata = {
  // Absolute URLs for canonical links and OpenGraph tags are built from this.
  // Without it Next emits relative ones, which crawlers and link previews
  // resolve against whatever host they happened to fetch from.
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Knotwork",
    // Pages set their own; this keeps the suffix in one place for the rest.
    template: "%s · Knotwork",
  },
  description,
  applicationName: "Knotwork",
  openGraph: {
    type: "website",
    siteName: "Knotwork",
    locale: "en_US",
    alternateLocale: ["en_GB"],
  },
  // No title or description here or above: Next then takes each page's own, so a shared link names the page it opens.
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${marcellus.variable} ${lato.variable}`}>
      {/* Nothing but the page here. The header and the local document belong to
          the (app) group; /seat deliberately gets neither. */}
      <body>
        <Season />
        <ReportUnhandled />
        <MovedRedirect />
        {children}
        {/* Cookieless page counts on the hosted instance. Vercel serves the
            endpoint, so a copy hosted anywhere else sends nothing. */}
        {onVercel() ? <PageCounts /> : null}
        {onVercel() ? <Speed /> : null}
      </body>
    </html>
  );
}