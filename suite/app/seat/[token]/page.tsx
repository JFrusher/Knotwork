import type { Metadata } from "next";
import { FindMySeat } from "@/components/share/FindMySeat";
import { PlanYourOwn } from "@/components/shell/PlanYourOwn";
import { Footer } from "@/components/shell/Footer";

export const metadata: Metadata = {
  title: "Find your seat",
  description: "Look up your table.",
  // The app's own preview is an advert for Knotwork, which is not what a couple are sending.
  openGraph: { title: "Find your seat", description: "Look up your table." },
  twitter: { card: "summary_large_image", title: "Find your seat", description: "Look up your table." },
  // A guest link is not for a search index, and the fragment that decrypts it
  // would never reach one anyway.
  robots: { index: false, follow: false },
};

export default async function SeatPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <FindMySeat token={token} />
      <PlanYourOwn source="guest" />
      {/* A guest looking at their own name is entitled to find the policy that
          says what was published about them. */}
      <Footer guest />
    </>
  );
}
