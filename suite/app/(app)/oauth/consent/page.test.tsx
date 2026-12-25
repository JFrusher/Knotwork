// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";

const details = {
  authorization_id: "a1",
  redirect_uri: "https://apps.example/oauth/callback",
  client: { id: "c1", name: "Claude" },
  user: { id: "sam", email: "sam@example.com" },
  scope: "openid",
};
const client = {
  auth: {
    getUser: async () => ({ data: { user: { id: "sam" } } }),
    oauth: { getAuthorizationDetails: async () => ({ data: details, error: null }) },
  },
};
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => client }));
const ConsentPage = (await import("./page")).default;

afterEach(cleanup);

// An app chooses its own name, so the name alone says nothing about who is asking.
test("says where the app will send you before you allow it", async () => {
  window.history.pushState({}, "", "/oauth/consent?authorization_id=a1");
  const { container } = render(<ConsentPage />);
  expect(await screen.findByText("https://apps.example/oauth/callback")).toBeTruthy();
  expect((await axe.run(container)).violations).toEqual([]);
});
