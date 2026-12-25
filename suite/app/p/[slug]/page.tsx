import type { Metadata } from "next";
import { PublicPlannerPage } from "@/components/weddings/PublicPlannerPage";
import { Footer } from "@/components/shell/Footer";

export const metadata: Metadata = {
  title: "Wedding planner",
  description: "What they offer, what couples said, and a way to ask about your date.",
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <>
      <PublicPlannerPage slug={slug} />
      <Footer guest />
    </>
  );
}
