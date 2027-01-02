import type { Metadata } from "next";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { SupplierDay } from "@/components/business/SupplierDay";
import { isBusiness } from "@/lib/business/access";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = { title: "Your day" };

export default async function SupplierWedding({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (await isBusiness("supplier")) ? <SupplierDay token={token} charis={charisAvailable()} /> : <SignInPrompt />;
}
