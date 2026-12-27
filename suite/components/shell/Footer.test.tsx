import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CONTROLLER } from "@/lib/legal";
import { Footer } from "./Footer";

afterEach(cleanup);

test("offers an email for saying what is missing, carrying nothing from the wedding", () => {
  render(<Footer />);
  const link = screen.getByRole("link", { name: "Something missing? Tell me." });
  const href = new URL(link.getAttribute("href")!);

  expect(href.protocol).toBe("mailto:");
  expect(href.pathname).toBe(CONTROLLER.email);
  expect(href.searchParams.get("subject")).toBe("Something missing from Knotwork");
  // Only a subject: nothing from the plan goes unless the couple writes it.
  expect([...href.searchParams.keys()]).toEqual(["subject"]);
});

test("names the build, so a bug report can quote it", async () => {
  // `build` reads the environment when first imported.
  vi.stubEnv("APP_VERSION", "0.1.0");
  vi.stubEnv("GIT_COMMIT_SHA", "abc1234");
  vi.resetModules();
  const { Footer: Fresh } = await import("./Footer");
  render(<Fresh />);
  expect(screen.getByText("v0.1.0", { exact: false })).toBeTruthy();
  expect(screen.getByRole("link", { name: "abc1234" }).getAttribute("href")).toBe(
    "https://github.com/JFrusher/Knotwork/commit/abc1234",
  );
});

test("groups the links, with the legal ones always there", () => {
  render(<Footer />);
  const nav = screen.getByRole("navigation", { name: "Footer" });
  for (const name of ["Calculators", "Charis", "Use with your AI", "Guides and stories", "What's new", "Privacy", "Terms"]) {
    expect(within(nav).getByRole("link", { name })).toBeTruthy();
  }
});

test("inside a tool the footer is one short row, still with the legal links and the source", () => {
  render(<Footer tool />);
  const nav = screen.getByRole("navigation", { name: "Footer" });
  for (const name of ["Guides", "What's new", "Privacy", "Terms", "Source code"]) {
    expect(within(nav).getByRole("link", { name })).toBeTruthy();
  }
  expect(within(nav).queryByRole("link", { name: "Seating chart maker" })).toBeNull();
});
