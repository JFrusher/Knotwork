import type { Metadata } from "next";
import { RsvpPage } from "@/components/rsvp/RsvpPage";
import { Footer } from "@/components/shell/Footer";

export const metadata: Metadata = {
  title: "Will you be there?",
  description: "Reply to your invitation.",
  // The app's own preview is an advert for Knotwork, which is not what a couple are sending.
  openGraph: { title: "Will you be there?", description: "Reply to your invitation." },
  twitter: { card: "summary_large_image", title: "Will you be there?", description: "Reply to your invitation." },
  // A guest's link is not for a search index, and the fragment that
  // opens it would never reach one anyway.
  robots: { index: false, follow: false },
};

export default async function RsvpRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <RsvpPage token={token} />
      {/* What an RSVP link holds, and what it keeps back, is in the policy. */}
      <Footer guest />
    </>
  );
}
