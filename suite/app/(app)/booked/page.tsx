import type { Metadata } from "next";
import { Booked } from "@/components/suppliers/Booked";

export const metadata: Metadata = { title: "Your bookings" };

export default function YourBookings() {
  return <Booked />;
}
