import { Footer } from "./Footer";

/** For a route that is just a page: the page, then the footer. */
export default function FooterLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Footer />
    </>
  );
}
