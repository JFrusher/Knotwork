"use client";

import dynamic from "next/dynamic";

/** The website builder, split out of the main bundle, as Boxes is. */
const SiteBuilder = dynamic(() => import("@/components/site/SiteBuilder").then((m) => m.SiteBuilder), { ssr: false });

export function WebsiteClient() {
  return <SiteBuilder />;
}
