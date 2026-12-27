import type { Metadata } from "next";
import { UseVenue } from "@/components/venues/UseVenue";

export const metadata: Metadata = { title: "Use a venue's layout" };

export default async function UseVenuePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ layout?: string; name?: string }> }) {
  const [{ token }, { layout, name }] = await Promise.all([params, searchParams]);
  return <UseVenue token={token} index={layout === undefined ? null : Number(layout)} name={name} />;
}
