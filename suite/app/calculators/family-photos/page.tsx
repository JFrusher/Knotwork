import type { Metadata } from "next";
import { FamilyPhotoList } from "@/components/calculators/Calculators";

export const metadata: Metadata = {
  title: "Wedding family photo list",
  description: "A family photo shot list for your wedding, in the order that lets relatives leave once they are done.",
  alternates: { canonical: "/calculators/family-photos" },
};

/** Outside the app's route group, like the drinks calculator: no wedding, no account, and a search engine finds a working page. */
export default function FamilyPhotoListPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl">Wedding family photo list</h1>
      <p className="mt-4 max-w-2xl text-slate">Tick who is in each family and get the group shots in a good order: each family on its own first, everyone last. Nothing you type is kept or sent anywhere.</p>
      <FamilyPhotoList />
    </main>
  );
}
