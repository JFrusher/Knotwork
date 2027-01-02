import type { Metadata } from "next";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { VenueRoom } from "@/components/business/VenueRoom";
import { isBusiness } from "@/lib/business/access";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = { title: "The room" };

export default async function VenueWedding({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (await isBusiness("venue")) ? <VenueRoom token={token} charis={charisAvailable()} /> : <SignInPrompt />;
}
