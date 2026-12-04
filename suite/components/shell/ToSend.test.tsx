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
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
  render(<ToSend />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "To send: 1 waiting" })));
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Send from us@example.com" })));
  expect(screen.getByText(/Nothing was sent/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Send from us@example.com" })).toBeTruthy();
  expect(useKnotworkStore.getState().raw["outbox"]).toEqual(raw.outbox);
});
