import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import PlannersPage from "./page";

afterEach(cleanup);

test("the planner referral link carries a source tag", () => {
  render(<PlannersPage />);
  expect(screen.getByText(/utm_source=planner&utm_medium=referral&utm_campaign=your-business-name/)).toBeTruthy();
});
