import type { Metadata } from "next";
import { VenueView } from "@/components/venues/VenueView";
import { Footer } from "@/components/shell/Footer";

export const metadata: Metadata = {
  title: "A venue's tables and layouts",
  description: "The tables a venue has, and how it suggests laying them out.",
  robots: { index: false, follow: false },
};

export default async function VenuePageRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <VenueView token={token} />
      <Footer guest />
    </>
  );
}
