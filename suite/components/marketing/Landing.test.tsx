import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import PlannersPage from "@/app/planners/page";
import SuppliersPage from "@/app/suppliers/page";
import VenuesPage from "@/app/venues/page";

afterEach(cleanup);

test.each([
  ["venue", VenuesPage],
  ["planner", PlannersPage],
  ["supplier", SuppliersPage],
])("a %s can download its badges", (who, Page) => {
  render(<Page />);
  const href = screen.getByRole("link", { name: "Download the badges" }).getAttribute("href")!;
  expect(href).toBe(`/badges/knotwork-${who}-badges.zip`);
  expect(existsSync(join(process.cwd(), "public", href))).toBe(true);
});
