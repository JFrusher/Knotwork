import type { Metadata } from "next";
import { UseVenue } from "@/components/venues/UseVenue";
import { UseVenueSetup } from "@/components/venues/UseVenueSetup";
import { currentUser } from "@/lib/accounts/serverClient";
import { switchedOn } from "@/lib/switches";

export const metadata: Metadata = { title: "Use a venue's layout" };

export default async function UseVenuePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ layout?: string; setup?: string; name?: string }> }) {
  const [{ token }, { layout, setup, name }] = await Promise.all([params, searchParams]);
  if (setup !== undefined) {
    return <UseVenueSetup token={token} index={Number(setup)} name={name ?? ""} offered={await switchedOn("tables", await currentUser({ inPage: true }))} />;
  }
  return <UseVenue token={token} index={layout === undefined ? null : Number(layout)} name={name} />;
}
