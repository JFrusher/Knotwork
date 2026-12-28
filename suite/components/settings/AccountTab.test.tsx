// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";

const stored = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  del: async (key: string) => void stored.delete(key),
  keys: async () => [...stored.keys()],
}));
const signOut = vi.fn(async () => ({ error: null }));
const session = { current: null as object | null };
vi.mock("@/lib/accounts/browserClient", () => ({
  browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "me", is_anonymous: false } } }), signOut, getSession: async () => ({ data: { session: session.current }, error: null }) } }),
}));
// The panels below the wedding have their own tests and their own fetches.
vi.mock("@/components/shell/SendFrom", () => ({ SendFrom: () => null }));
vi.mock("@/components/settings/CountdownEmails", () => ({ CountdownEmails: () => null }));
vi.mock("@/components/auth/Passkeys", () => ({ Passkeys: () => null }));
vi.mock("@/components/auth/ConnectedApps", () => ({ ConnectedApps: () => null }));
const download = vi.fn();
const onAccount = { error: null as Error | null };
vi.mock("@/lib/documents/assets", () => ({ syncAssets: async () => undefined, allAssetsSent: async () => !onAccount.error }));
vi.mock("@/lib/data/backup", () => ({ downloadWedding: () => download() }));

const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { fingerprintParts } = await import("@/lib/documents/mergeCloudDocument");
const { AccountTab } = await import("./AccountTab");

const named = (names: string) => {
  const doc = emptyKnotwork();
  return { ...doc, event: { ...doc.event, coupleNames: names } } as unknown as Record<string, unknown>;
};

beforeEach(() => {
  stored.clear();
  signOut.mockClear();
  session.current = null;
  download.mockClear();
  onAccount.error = null;
  const raw = named("Alex & Sam");
  stored.set("knotwork.document", raw);
  // Saved to the account: what the two agreed on is what is here.
  useKnotworkStore.setState({ status: "ready", raw, weddingId: "w1", cloudStatus: "disabled", cloudAgreed: fingerprintParts(raw) });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ weddings: [] })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = () =>
  render(
    <ConfirmProvider>
      <AccountTab />
    </ConfirmProvider>,
  );
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const askToRemove = async () => {
  open();
  await press("Sign out");
  await press("Sign out and remove it");
};

test("a list of weddings that will not load is not read as having none", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  open();
  expect(await screen.findByText(/Could not load your account/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start our wedding" })).toBeNull();
});

test("a wedding the account holds is removed without another question", async () => {
  await askToRemove();
  await waitFor(() => expect(stored.has("knotwork.document")).toBe(false));
});

test("changes the account does not hold are said first, with a backup, before anything goes", async () => {
  useKnotworkStore.setState({ raw: named("Alex & Robin") });
  await askToRemove();
  expect((await screen.findByRole("alert")).textContent).toContain("Removing now deletes them");
  expect(signOut).not.toHaveBeenCalled();
  await press("Download a backup");
  expect(download).toHaveBeenCalled();
  expect(stored.has("knotwork.document")).toBe(true);
  await press("Remove anyway");
  await waitFor(() => expect(stored.has("knotwork.document")).toBe(false));
});

test("a wedding put aside with changes waiting is said too", async () => {
  stored.set("knotwork.wedding.w2", { document: named("Priya & Jo"), link: { weddingId: "w2", version: 1, agreed: fingerprintParts(named("Priya")) } });
  await askToRemove();
  expect((await screen.findByRole("alert")).textContent).toContain("Another wedding on this device");
  expect(stored.has("knotwork.wedding.w2")).toBe(true);
});

test("a part taken out on both sides is not a change waiting", async () => {
  const { raw, cloudAgreed } = useKnotworkStore.getState();
  useKnotworkStore.setState({ raw, cloudAgreed: { ...cloudAgreed, "guests/gone": "absent" } });
  await askToRemove();
  await waitFor(() => expect(stored.has("knotwork.document")).toBe(false));
});

test("copies kept only on this device are said before they go", async () => {
  stored.set("knotwork.copies", [{ id: "1", keptAt: "2026-12-01", why: "", document: named("Old") }]);
  await askToRemove();
  expect((await screen.findByRole("alert")).textContent).toContain("copies kept on this device");
  expect(stored.has("knotwork.copies")).toBe(true);
});

test("a font or picture the account does not have is said before it goes", async () => {
  onAccount.error = new Error("not uploaded");
  await askToRemove();
  expect((await screen.findByRole("alert")).textContent).toContain("Removing now deletes them");
});

test("nothing can be cancelled into happening anyway: Cancel waits for the check", async () => {
  useKnotworkStore.setState({ raw: named("Alex & Robin"), syncToCloud: () => new Promise(() => {}) });
  await askToRemove();
  expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
});

test.each([
  ["partner", false],
  ["planner", true],
])("a %s deleting their account: the wedding here stays tied to it: %s", async (role, tied) => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  stored.set("knotwork.cloud.link", { weddingId: "w1", version: 1, agreed: {} });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ weddings: [{ weddingId: "w1", role, names: "", date: "" }] })));
  open();
  await press("Delete my account");
  const asked = await screen.findByRole("dialog");
  fireEvent.click([...asked.querySelectorAll("button")].find((b) => b.textContent?.includes("Delete my account"))!);
  await waitFor(() => expect(signOut).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 0));
  expect(stored.has("knotwork.cloud.link")).toBe(tied);
  expect(stored.has("knotwork.document")).toBe(true);
});

test.each(["Sign out and remove it", "Sign out and keep it here"])("'%s' out of reach of the server removes nothing and says so", async (button) => {
  signOut.mockResolvedValueOnce({ error: new Error("offline") as unknown as null });
  session.current = {};
  open();
  await press("Sign out");
  await press(button);
  expect((await screen.findByRole("alert")).textContent).toContain("still signed in");
  expect(stored.has("knotwork.document")).toBe(true);
});

test("a session the server had already ended is signed out, and the wedding goes", async () => {
  signOut.mockResolvedValueOnce({ error: new Error("session not found") as unknown as null });
  open();
  await press("Sign out");
  await press("Sign out and remove it");
  await waitFor(() => expect(stored.has("knotwork.document")).toBe(false));
});
