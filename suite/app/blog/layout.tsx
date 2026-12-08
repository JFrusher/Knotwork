import { Footer } from "@/components/shell/Footer";

/** The guides end in the same footer as the app, so a reader from a search can find the rest of Knotwork. */
export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Footer />
    </>
  );
}
