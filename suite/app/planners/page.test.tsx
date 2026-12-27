import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import PlannersPage from "./page";

afterEach(cleanup);

test("it does not say visits from a planner's link are counted: addresses are cut before they are", () => {
  render(<PlannersPage />);
  expect(document.body.textContent).not.toMatch(/utm_|counted/);
});
