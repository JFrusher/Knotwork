import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Testimonials } from "./Testimonials";
import { TESTIMONIALS } from "@/lib/testimonials";

afterEach(cleanup);

test("with no quotes it renders nothing", () => {
  const { container } = render(<Testimonials quotes={[]} />);
  expect(container.innerHTML).toBe("");
});

test("each real quote is shown with who said it", () => {
  render(<Testimonials quotes={[{ quote: "We seated 90 guests in an evening.", name: "A couple" }]} />);
  expect(screen.getByText(/We seated 90 guests/)).toBeTruthy();
  expect(screen.getByText("A couple")).toBeTruthy();
});

test("the shipped list is empty until a couple has said yes", () => {
  expect(TESTIMONIALS).toHaveLength(0);
});
