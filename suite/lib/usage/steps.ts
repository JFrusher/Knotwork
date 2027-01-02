import { GUESTS, TOOLS } from "@/lib/tools";

/** What a visit count may name: the app's pages with nothing private in their address, and opening the example. */
export const STEPS: Record<string, string> = {
  "/": "Front page",
  "/welcome": "Welcome",
  "example-opened": "Opened the example",
  ...Object.fromEntries([GUESTS, ...TOOLS].map((tab) => [tab.href, tab.name])),
  "/setup": "Setup",
  "/settings": "Settings",
  "/login": "Sign in",
};
