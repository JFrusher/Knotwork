import type { Metadata } from "next";
import Link from "next/link";
import { GuestSite } from "@/components/site/GuestSite";

export const metadata: Metadata = {
  title: "You are invited",
  description: "A wedding website for guests.",
  // The app's own preview is an advert for Knotwork, which is not what a couple are sending.
  openGraph: { title: "You are invited", description: "A wedding website for guests." },
  twitter: { card: "summary_large_image", title: "You are invited", description: "A wedding website for guests." },
  // A guest's link is not for a search index, and the fragment that opens it would never reach one anyway.
  robots: { index: false, follow: false },
};

const LINK = "inline-flex min-h-11 items-center underline underline-offset-2 hover:text-charcoal";

export default async function SiteRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <GuestSite token={token} />
      {/* The couple's page, so not the app's footer: the policy that says what this link holds, and the source the AGPL owes a visitor. */}
      <footer className="flex flex-wrap justify-center gap-x-5 px-4 py-4 text-xs text-slate print:hidden">
        <Link href="/" className={LINK}>Made with Knotwork</Link>
        <Link href="/privacy" className={LINK}>Privacy</Link>
        <a href="https://github.com/JFrusher/Knotwork" className={LINK}>Source code</a>
      </footer>
    </>
  );
}
