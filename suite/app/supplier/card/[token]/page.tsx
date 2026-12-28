import type { Metadata } from "next";
import { Footer } from "@/components/shell/Footer";
import { CardView } from "@/components/suppliers/CardView";

export const metadata: Metadata = { title: "A supplier's card", robots: { index: false, follow: false } };

export default async function SupplierCardRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <CardView token={token} />
      <Footer guest />
    </>
  );
}
