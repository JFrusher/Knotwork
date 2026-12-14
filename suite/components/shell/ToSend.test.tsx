import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { ToSend } = await import("./ToSend");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows how many wait, and each message with who it is for", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ email: null }))));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  const raw = {
    ...emptyKnotwork(),
    crew: { teams: [{ id: "t1", name: "Florist", email: "f@example.com", phone: "" }] },
    outbox: { messages: [{ id: "m1", to: { kind: "team", id: "t1" }, subject: "Final details", body: "Hello", from: "charis", addedAt: "2026-12-04" }] },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
  render(<ToSend />);
  const button = screen.getByRole("button", { name: "To send: 1 waiting" });
  await act(async () => fireEvent.click(button));
  expect(screen.getByText("Florist")).toBeTruthy();
  expect(screen.getByText("from Charis")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Email Florist" })).toBeTruthy();
});

test("a send that cannot reach Knotwork keeps the message, says so, and can be tried again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/mail/send") throw new TypeError("offline");
      return new Response(JSON.stringify({ email: "us@example.com" }));
    }),
  );
  const raw = {
    ...emptyKnotwork(),
    crew: { teams: [{ id: "t1", name: "Florist", email: "f@example.com", phone: "" }] },
    outbox: { messages: [{ id: "m1", to: { kind: "team", id: "t1" }, subject: "Final details", body: "Hello", from: "charis", addedAt: "2026-12-04" }] },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), weddingId: "00000000-0000-4000-8000-000000000001" });
  render(<ToSend />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "To send: 1 waiting" })));
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Send from us@example.com" })));
  expect(screen.getByText(/it will not go twice/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Send from us@example.com" })).toBeTruthy();
  expect(useKnotworkStore.getState().raw["outbox"]).toEqual(raw.outbox);
});

test("a message the other of you sent a moment ago leaves the tray, not sent twice", async () => {
  const sends: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/mail/send") return new Response(JSON.stringify({ email: "us@example.com" }));
      sends.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ error: "This message has already been sent.", sent: true }), { status: 409 });
    }),
  );
  const raw = {
    ...emptyKnotwork(),
    crew: { teams: [{ id: "t1", name: "Florist", email: "f@example.com", phone: "" }] },
    outbox: { messages: [{ id: "m1", to: { kind: "team", id: "t1" }, subject: "Final details", body: "Hello", from: "charis", addedAt: "2026-12-04" }] },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), weddingId: "00000000-0000-4000-8000-000000000001" });
  render(<ToSend />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "To send: 1 waiting" })));
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Send from us@example.com" })));
  expect(sends).toEqual([expect.objectContaining({ wedding: "00000000-0000-4000-8000-000000000001", id: "m1" })]);
  expect((useKnotworkStore.getState().raw["outbox"] as { messages: unknown[] }).messages).toEqual([expect.objectContaining({ id: "m1", sentAt: expect.any(String) })]);
});

test("Sent it moves a message to the archive, and Not sent after all brings it back", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ email: null }))));
  const raw = {
    ...emptyKnotwork(),
    crew: { teams: [{ id: "t1", name: "Florist", email: "f@example.com", phone: "" }] },
    outbox: { messages: [{ id: "m1", to: { kind: "team", id: "t1" }, subject: "Final details", body: "Hello", from: "charis", addedAt: "2026-12-04" }] },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
  render(<ToSend />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "To send: 1 waiting" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sent it" })));
  expect(screen.getByText("Sent (1)")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Sent it" })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Not sent after all" })));
  expect(screen.queryByText("Sent (1)")).toBeNull();
  expect(screen.getByRole("button", { name: "Sent it" })).toBeTruthy();
});
