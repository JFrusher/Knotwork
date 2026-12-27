import type { Metadata } from "next";
import { AddCard } from "@/components/suppliers/AddCard";

export const metadata: Metadata = { title: "Add a supplier" };

export default async function AddSupplierCardRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <AddCard token={token} />;
}
