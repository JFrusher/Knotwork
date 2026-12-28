import type { Metadata } from "next";
import { ConnectVenue } from "@/components/venues/ConnectVenue";

export const metadata: Metadata = { title: "Connect with your venue" };

export default async function ConnectVenuePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ConnectVenue token={token} />;
}
