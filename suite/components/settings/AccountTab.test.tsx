// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined, keys: async () => [] }));
vi.mock("@/lib/accounts/browserClient", () => ({
  browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "me", is_anonymous: false } } }) } }),
}));
// The panels below the wedding have their own tests and their own fetches.
vi.mock("@/components/shell/SendFrom", () => ({ SendFrom: () => null }));
vi.mock("@/components/settings/CountdownEmails", () => ({ CountdownEmails: () => null }));
vi.mock("@/components/auth/Passkeys", () => ({ Passkeys: () => null }));
vi.mock("@/components/auth/ConnectedApps", () => ({ ConnectedApps: () => null }));

const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { AccountTab } = await import("./AccountTab");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a list of weddings that will not load is not read as having none", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  render(
    <ConfirmProvider>
      <AccountTab />
    </ConfirmProvider>,
  );
  expect(await screen.findByText(/Could not load your account/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start our wedding" })).toBeNull();
});
