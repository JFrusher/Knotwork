import type { Metadata } from "next";
import { WebsiteClient } from "./WebsiteClient";

export const metadata: Metadata = {
  title: "Website",
  description: "A page for your guests, made from the wedding you have planned.",
  // Not linked from anywhere until guests can be sent the site.
  robots: { index: false, follow: false },
};

export default function WebsitePage() {
  return <WebsiteClient />;
}
