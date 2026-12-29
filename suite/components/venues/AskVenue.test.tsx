// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { AskVenue } from "./AskVenue";

afterEach(cleanup);

test("opens the couple's own email with a link to the venues page and no address filled in", () => {
  useKnotworkStore.setState({ raw: {} });
  render(<AskVenue />);
  const href = screen.getByRole("link", { name: "Ask your venue for their tables" }).getAttribute("href")!;
  expect(href.startsWith("mailto:?subject=")).toBe(true);
  expect(decodeURIComponent(href)).toContain(`${window.location.origin}/venues`);
});

test("is not offered once the plan is checked against a venue's tables", () => {
  useKnotworkStore.setState({ raw: { seating: { venueStock: { venue: "The Barn", stock: [] } } } });
  render(<AskVenue />);
  expect(screen.queryByRole("link")).toBeNull();
});
