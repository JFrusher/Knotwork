import type { Metadata } from "next";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { Booked } from "@/components/suppliers/Booked";
import { isBusiness } from "@/lib/business/access";

export const metadata: Metadata = { title: "Your bookings" };

export default async function SupplierBookings() {
  return (await isBusiness("supplier")) ? <Booked at="/business/supplier/weddings" /> : <SignInPrompt />;
}
