import type { Metadata } from "next";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { VenueHome } from "@/components/venues/VenueHome";
import { isBusiness } from "@/lib/business/access";

export const metadata: Metadata = { title: "Your venue page" };

export default async function VenueOwnPage() {
  return (await isBusiness("venue")) ? <VenueHome onBusiness /> : <SignInPrompt />;
}
