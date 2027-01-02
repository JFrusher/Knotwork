import type { Metadata } from "next";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { VenueHome } from "@/components/business/VenueHome";
import { isBusiness } from "@/lib/business/access";

export const metadata: Metadata = { title: "Venue bookings" };

export default async function VenueBookings() {
  return (await isBusiness("venue")) ? <VenueHome /> : <SignInPrompt />;
}
