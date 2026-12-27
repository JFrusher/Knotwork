// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { newGuest } from "@/lib/model/factories";

vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void settle(undefined),
}));
vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({}) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { rsvpUrl, useRsvpLinks } = await import("@/lib/rsvp/links");
const { proofOf } = await import("@/lib/rsvp/schemas");
const { RsvpPage } = await import("@/components/rsvp/RsvpPage");
const { RsvpInbox } = await import("./RsvpInbox");
const { RsvpSetup } = await import("./RsvpSetup");

const TOKEN = "0".repeat(32);

/** The RSVP routes, in memory: what the couple published, and the answers sent to it. */
function server() {
  let link: Record<string, unknown> | null = null;
  let answers: Array<Record<string, unknown>> = [];
  return async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const method = init?.method ?? "GET";
    if (url === `/api/rsvp/${TOKEN}` && method === "GET") return Response.json({ ciphertext: link!["ciphertext"], iv: link!["iv"], closed: false });
    if (url === `/api/rsvp/${TOKEN}`) {
      if (body.proof !== (await proofOf(link!["key"] as string, TOKEN))) return Response.json({ error: "This link is not live." }, { status: 404 });
      answers = [{ responseKey: body.responseKey, ciphertext: body.ciphertext, iv: body.iv, linkId: link!["linkId"], submittedAt: "2026-12-21T22:00:00.000Z", appliedAt: null, late: false, previous: [] }];
      return Response.json({ ok: true });
    }
    if (url === "/api/rsvp" && method === "PUT") {
      link = { ...body, token: TOKEN, publishedAt: "2026-12-21T21:00:00.000Z" };
      return Response.json({ token: TOKEN, publishedAt: "2026-12-21T21:00:00.000Z" });
    }
    if (url === "/api/rsvp/answers") {
      answers = answers.map((a) => ({ ...a, appliedAt: "2026-12-21T22:01:00.000Z" }));
      return Response.json({ applied: body.answers.length });
    }
    if (url.startsWith("/api/rsvp?")) return Response.json({ links: [link], answers });
    throw new Error(`Not a route here: ${method} ${url}`);
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("a reply goes from the couple's setup, through a guest's phone, into the guest list", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  vi.stubGlobal("fetch", vi.fn(server()));
  const doc = migrate({ guests: { ada: newGuest({ id: "ada", firstName: "Ada", lastName: "Example" }) } });
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", doc, raw: doc as unknown as Record<string, unknown> });
  useRsvpLinks.setState({ weddingId: "w1", links: [], answers: [], problem: null });

  const setup = render(<ConfirmProvider><RsvpSetup open onClose={() => {}} /></ConfirmProvider>);
  press("Start");
  for (let i = 0; i < 6; i++) press("Next");
  press("Make my link");
  await screen.findByRole("button", { name: "Make another link" });
  // Nobody has answered yet, so they can be reminded.
  press(await screen.findByRole("button", { name: "Still to reply: 1" }).then((b) => b.textContent!));
  expect(screen.getByRole("button", { name: "Copy reminder" })).toBeTruthy();
  setup.unmount();

  window.location.hash = new URL(rsvpUrl(useRsvpLinks.getState().links![0]!, "https://example.com")).hash;
  vi.useFakeTimers({ toFake: ["Date"] });
  const phone = render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Ada" } });
  press("Ada Example");
  fireEvent.click(screen.getByLabelText("Yes, I will be there"));
  fireEvent.change(screen.getByLabelText(/what you eat/), { target: { value: "vegan" } });
  vi.setSystemTime(Date.now() + 10_000);
  press("Send my answer");
  await screen.findByText(/Thank you, Ada Example/);
  phone.unmount();

  await act(() => useRsvpLinks.getState().load("w1"));
  render(<ConfirmProvider><RsvpInbox /></ConfirmProvider>);
  expect(await screen.findByText("1 reply waiting")).toBeTruthy();
  expect(screen.getByText("vegan")).toBeTruthy();
  press("Add to my list");
  await vi.waitFor(() => expect(screen.queryByText("1 reply waiting")).toBeNull());
  expect(useKnotworkStore.getState().doc.guests["ada"]).toMatchObject({ rsvpStatus: "confirmed", dietaryRaw: "vegan" });
});
