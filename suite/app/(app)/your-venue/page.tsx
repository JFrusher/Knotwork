import type { Metadata } from "next";
import { VenueHome } from "@/components/venues/VenueHome";

export const metadata: Metadata = { title: "Your venue" };

export default function YourVenue() {
  return <VenueHome />;
}
