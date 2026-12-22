import type { Metadata } from "next";
import { Footer } from "@/components/shell/Footer";
import { GuestSite } from "@/components/site/GuestSite";

export const metadata: Metadata = {
  title: "You are invited",
  description: "A wedding website for guests.",
  // A guest's link is not for a search index, and the fragment that opens it would never reach one anyway.
  robots: { index: false, follow: false },
};

export default async function SiteRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <GuestSite token={token} />
      {/* What a website link holds, and what it keeps back, is in the policy. */}
      <Footer />
    </>
  );
}
