import type { Metadata } from "next";
import { Overview } from "@/components/shell/Overview";
import { Countdown } from "@/components/shell/Countdown";
import { WeddingPack } from "@/components/shell/WeddingPack";
import { ExampleBanner } from "@/components/shell/ExampleBanner";
import { KeepItSafe } from "@/components/shell/KeepItSafe";
import { PartnerNudge } from "@/components/shell/PartnerNudge";
import { GuestLinkNudge } from "@/components/shell/GuestLinkNudge";
import { FrontPage } from "@/components/shell/FrontPage";
import { WeddingBrand } from "@/components/brand/WeddingBrand";
import { WrappedCard } from "@/components/shell/WrappedCard";
import { FortnightCard } from "@/components/shell/FortnightCard";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  // `absolute` so the root template does not append the suffix to the name it
  // is a suffix of.
  title: { absolute: "Knotwork: a free, open-source wedding planner" },
  // Here, not in the root layout: a root canonical is inherited by every page that sets none, which told search engines each app page was a copy of this one.
  alternates: { canonical: "/" },
  // The rest of the app is kept out of search; see the layout.
  robots: { index: true },
  description:
    "Plan the whole wedding in one place: guest list, seating chart, place cards and the day's timeline, all agreeing with each other. Free, no sign-up.",
};

/**
 * The wedding at a glance — or, while there is no wedding yet, the welcome.
 *
 * Someone with a wedding opens this page to find out where things stand, so
 * that is what it answers: no pitch, the promises about nothing being uploaded
 * kept in the Data panel next to the buttons they describe. Someone with
 * nothing in it yet has a different question — what is this, and how do I try
 * it? — and gets `Welcome` until anything is in the wedding (see `FrontPage`).
 */
// What Knotwork is, in the terms AI answers and rich results quote.
const app = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Knotwork",
  url: siteUrl(),
  description:
    "A free, open-source wedding planner: guest list, seating chart, place cards, the day's timeline, budget and helpers' jobs, all kept in agreement. No account needed.",
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any (web browser)",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  sameAs: "https://github.com/JFrusher/Knotwork",
};

export default function Home() {
  return (
    <>
    <JsonLd data={app} />
    {/* The name a search result shows above the address, instead of "vercel.app". */}
    <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: "Knotwork", url: siteUrl() }} />
    <FrontPage
      dashboard={
        <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
          <WeddingBrand />
          <ExampleBanner />
          <KeepItSafe />
          <PartnerNudge />
          <GuestLinkNudge />
          <Countdown />
          <FortnightCard />
          <WrappedCard />

          <Overview />

          <section id="wedding-pack" className="mt-12">
            <WeddingPack />
          </section>
        </div>
      }
    />
    </>
  );
}
