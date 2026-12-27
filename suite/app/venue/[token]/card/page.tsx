import type { Metadata } from "next";
import { ShowRoundCard } from "@/components/venues/ShowRoundCard";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = { title: "Show-round card", robots: { index: false, follow: false } };

export default async function ShowRoundCardRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ShowRoundCard token={token} url={`${siteUrl()}/venue/${token}`} />;
}
