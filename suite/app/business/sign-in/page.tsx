import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/accounts/SignInForm";
import { businessKinds } from "@/lib/business/access";

export const metadata: Metadata = { title: "Business sign in" };

export default async function BusinessSignIn() {
  if (await businessKinds()) redirect("/business");
  return <SignInForm next="/business" title="Business sign in" lede="For venues, suppliers and planners. There is no password." />;
}
