import type { Metadata } from "next";
import { QuoteAccept } from "@/components/weddings/QuoteAccept";
import { Footer } from "@/components/shell/Footer";

export const metadata: Metadata = {
  title: "Your quote",
  description: "Read your quote and accept it.",
  robots: { index: false, follow: false },
};

export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <QuoteAccept token={token} />
      <Footer guest />
    </>
  );
}
