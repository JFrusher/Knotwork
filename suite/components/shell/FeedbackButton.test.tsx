import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeedbackButton } from "./FeedbackButton";

vi.mock("next/navigation", () => ({ usePathname: () => "/guests" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("sends the chosen stars and topic, then says thank you", async () => {
  const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  const user = userEvent.setup();
  render(<FeedbackButton />);
  await user.click(screen.getByRole("button", { name: "Give feedback" }));
  const send = screen.getByRole("button", { name: "Send" });
  expect((send as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByLabelText(/4 of 5/));
  await user.click(screen.getByLabelText("Seating"));
  await user.click(send);
  await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
  const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(init.body as string)).toEqual({ rating: 4, topic: "seating", message: "", page: "/guests" });
});

test("shows an error and lets you retry when the network fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  const user = userEvent.setup();
  render(<FeedbackButton />);
  await user.click(screen.getByRole("button", { name: "Give feedback" }));
  await user.click(screen.getByLabelText(/5 of 5/));
  await user.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(false);
});
