import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import SuppliersPage from "./page";

afterEach(cleanup);

test("the email a supplier sends their couple says what to send, and where to read about it", () => {
  render(<SuppliersPage />);
  const [ask] = screen.getAllByRole("link", { name: "Ask a couple for your link" });
  const body = new URL(ask!.getAttribute("href")!).searchParams.get("body");
  expect(body).toContain("Knotwork link");
  expect(body).toMatch(/\/suppliers$/);
});
