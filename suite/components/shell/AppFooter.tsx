"use client";

import { usePathname } from "next/navigation";
import { Footer } from "./Footer";

/** The full footer where a visitor arrives; a short one inside the tools. */
export function AppFooter() {
  const path = usePathname();
  return <Footer tool={path !== "/" && path !== "/login"} />;
}
