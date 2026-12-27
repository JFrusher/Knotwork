import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

const signInWithOtp = vi.fn(async (_: unknown) => ({ error: null }));
const verifyOtp = vi.fn(async (_: unknown): Promise<{ error: { message: string } | null }> => ({ error: null }));
const signInWithOAuth = vi.fn(async (_: unknown): Promise<{ error: { message: string } | null }> => ({ error: null }));
const signInWithPasskey = vi.fn(
  async (_?: unknown): Promise<{ data: { session: object } | null; error: { message: string; cause?: { name: string } } | null }> => ({
    data: { session: {} },
    error: null,
  }),
);
const getUser = vi.fn(async () => ({ data: { user: null } }));
const client = { auth: { signInWithOtp, verifyOtp, signInWithOAuth, signInWithPasskey, getUser } };
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => client }));
const enabledProviders = vi.fn(async (): Promise<string[]> => ["google"]);
vi.mock("@/lib/accounts/providers", () => ({ enabledProviders }));
// The real page only shows where accounts are set up, so this is always set.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";

const { default: LoginPage } = await import("./page");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function at(search: string) {
  vi.stubGlobal("location", { ...window.location, origin: "https://app.example", search, assign: vi.fn(), replace: vi.fn() });
}

test("emails a code, then six digits sign in on their own, through the callback", async () => {
  at("?next=%2Finvite%2Fabc123");
  await act(async () => render(<LoginPage />));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /email me a code/i })));
  expect(signInWithOtp).toHaveBeenCalledWith({ email: "sam@example.com", options: { emailRedirectTo: expect.stringContaining("/auth/callback") } });

  await act(async () => fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123 456" } }));
  expect(verifyOtp).toHaveBeenCalledWith({ email: "sam@example.com", token: "123456", type: "email" });
  expect(window.location.assign).toHaveBeenCalledWith("https://app.example/auth/callback?next=%2Finvite%2Fabc123");
});

test("a wrong code says so and clears the field for the next try", async () => {
  verifyOtp.mockResolvedValueOnce({ error: { message: "Token has expired or is invalid" } });
  at("");
  await act(async () => render(<LoginPage />));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /email me a code/i })));
  await act(async () => fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "000000" } }));
  expect(screen.getByRole("alert").textContent).toMatch(/did not work/);
  expect((screen.getByLabelText("Verification code") as HTMLInputElement).value).toBe("");
  expect(window.location.assign).not.toHaveBeenCalled();
});

test("Google returns through the callback, carrying where the person was going", async () => {
  at("?next=%2Finvite%2Fabc123");
  await act(async () => render(<LoginPage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /continue with google/i })));
  expect(signInWithOAuth).toHaveBeenCalledWith({
    provider: "google",
    options: { redirectTo: "https://app.example/auth/callback?next=%2Finvite%2Fabc123" },
  });
});

test("a planner is taken on to their clients' weddings", async () => {
  at("");
  await act(async () => render(<LoginPage />));
  fireEvent.click(screen.getByRole("radio", { name: "Weddings for clients" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /continue with google/i })));
  expect(signInWithOAuth).toHaveBeenCalledWith({
    provider: "google",
    options: { redirectTo: "https://app.example/auth/callback?next=%2Fweddings" },
  });
});

test("on the way to an invite there is no couple-or-planner choice to make", async () => {
  at("?next=%2Finvite%2Fabc123");
  await act(async () => render(<LoginPage />));
  expect(screen.getByRole("heading", { name: "Join the wedding" })).toBeTruthy();
  expect(screen.queryByRole("radiogroup")).toBeNull();
});

test("a provider that cannot start says so and frees the buttons", async () => {
  signInWithOAuth.mockResolvedValueOnce({ error: { message: "Provider is not enabled" } });
  at("");
  await act(async () => render(<LoginPage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /continue with google/i })));
  expect(screen.getByRole("alert").textContent).toBe("Provider is not enabled");
  expect(screen.getByRole("button", { name: /continue with google/i })).toHaveProperty("disabled", false);
});

test("a passkey signs in and finishes through the callback", async () => {
  vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
  at("");
  await act(async () => render(<LoginPage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /sign in with a passkey/i })));
  expect(signInWithPasskey).toHaveBeenCalledWith({ options: {} });
  expect(window.location.assign).toHaveBeenCalledWith("https://app.example/auth/callback");
});

test("closing the passkey sheet is not an error", async () => {
  vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
  signInWithPasskey.mockResolvedValueOnce({ data: null, error: { message: "x", cause: { name: "NotAllowedError" } } });
  at("");
  await act(async () => render(<LoginPage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /sign in with a passkey/i })));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(window.location.assign).not.toHaveBeenCalled();
});

test("with no provider and no passkeys there is no 'or' — just the email code", async () => {
  enabledProviders.mockResolvedValueOnce([]);
  at("");
  await act(async () => render(<LoginPage />));
  expect(screen.queryByRole("button", { name: /continue with|passkey/i })).toBeNull();
  expect(screen.queryByRole("separator")).toBeNull();
  expect(screen.getByRole("button", { name: /email me a code/i })).toBeTruthy();
});

test("settings that cannot be read offer no Google, and the email code still works", async () => {
  enabledProviders.mockRejectedValueOnce(new Error("Auth settings answered 500."));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  at("");
  await act(async () => render(<LoginPage />));
  expect(screen.queryByRole("button", { name: /continue with/i })).toBeNull();
  expect(screen.getByRole("button", { name: /email me a code/i })).toBeTruthy();
});

test("someone already signed in goes straight to their weddings, and nowhere else", async () => {
  getUser.mockResolvedValue({ data: { user: { id: "u" } as never } });
  at("?next=%2Flibrary");
  await act(async () => render(<LoginPage />));
  expect(window.location.replace).not.toHaveBeenCalled();
  cleanup();

  at("?next=%2Fweddings");
  await act(async () => render(<LoginPage />));
  expect(window.location.replace).toHaveBeenCalledWith("https://app.example/auth/callback?next=%2Fweddings");
  getUser.mockResolvedValue({ data: { user: null } });
});
