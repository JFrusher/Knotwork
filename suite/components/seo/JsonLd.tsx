import { siteUrl } from "@/lib/env";

/** Structured data for search engines and AI answers. `<` is escaped so no value can close the script. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** A calculator page as a free web application, for search engines and AI answers. */
export function calculator(name: string, description: string, path: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name,
    description,
    url: `${siteUrl()}${path}`,
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Any (web browser)",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    isPartOf: { "@type": "WebSite", name: "Knotwork", url: siteUrl() },
  };
}
