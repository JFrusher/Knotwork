import type { Metadata } from "next";
import { WebsiteClient } from "./WebsiteClient";

export const metadata: Metadata = {
  title: "Website",
  description: "A page for your guests, made from the wedding you have planned.",
};

export default function WebsitePage() {
  return <WebsiteClient />;
}
