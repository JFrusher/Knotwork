import type { Metadata } from "next";
import { WrappedPage } from "@/components/shell/WrappedPage";

export const metadata: Metadata = {
  title: "Wedding wrapped",
  description: "Your wedding in a few big numbers, as pictures to post.",
};

export default function Wrapped() {
  return <WrappedPage />;
}
