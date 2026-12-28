// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AskVenue, BackToVenue } from "./AskVenue";

vi.mock("@/lib/accounts/browserClient", () => ({
  browserClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { user_metadata: { venue: true } } } } }) } }),
}));

afterEach(cleanup);

test("a venue is shown the way back to its page, not asked to write to a venue", async () => {
  render(
    <>
      <AskVenue />
      <BackToVenue />
    </>,
  );
  expect((await screen.findByRole("link", { name: "Add this room to your venue page" })).getAttribute("href")).toBe("/your-venue");
  expect(screen.queryByRole("link", { name: "Ask your venue for their tables" })).toBeNull();
});
