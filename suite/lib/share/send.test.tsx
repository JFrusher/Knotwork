// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CopyButton } from "@/components/guests/CopyButton";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a device with a share sheet can send a link or a message straight from it", () => {
  const share = vi.fn(async () => {});
  vi.stubGlobal("navigator", { share });
  render(<CopyButton text="https://example.com/rsvp/abc#k=1" label="Copy link" />);
  fireEvent.click(screen.getByRole("button", { name: "Send link" }));
  expect(share).toHaveBeenCalledWith({ url: "https://example.com/rsvp/abc#k=1" });
  cleanup();
  render(<CopyButton text="Hi Sam, can you make it? https://example.com/x" label="Copy message" />);
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(share).toHaveBeenLastCalledWith({ text: "Hi Sam, can you make it? https://example.com/x" });
});

test("without one there is only Copy", () => {
  vi.stubGlobal("navigator", {});
  render(<CopyButton text="https://example.com" />);
  expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
});
