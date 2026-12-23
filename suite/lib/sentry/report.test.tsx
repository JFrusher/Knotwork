// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import AppError from "@/app/error";
import ErrorBoundary from "@/apps/seating/components/ui/ErrorBoundary";
import { pushDocument } from "@/lib/documents/cloudSync";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

const { captureException, captureMessage } = vi.hoisted(() => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException, captureMessage }));
vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("@/lib/documents/cloudSync", async (real) => ({ ...(await real<object>()), pushDocument: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@sentry.example/1");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test("a page that stopped is reported", async () => {
  const error = new Error("broke");
  render(<AppError error={error} reset={() => {}} />);
  await waitFor(() => expect(captureException).toHaveBeenCalledWith(error, { tags: { where: "a page stopped" } }));
});

test("a Seating panel that stopped is reported", async () => {
  const error = new Error("broke");
  const Broken = () => {
    throw error;
  };
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  await waitFor(() => expect(captureException).toHaveBeenCalledWith(error, { tags: { where: "a Seating panel stopped" } }));
});

test("a save the account refused is reported by kind, without the guest it names", async () => {
  vi.mocked(pushDocument).mockResolvedValue({ ok: false, reason: "invalid", errors: ["Rowan Ashdown is assigned to table 4, which does not exist"], codes: ["guest at unknown table"] });
  useKnotworkStore.setState({ weddingId: "w1", cloudStatus: "idle", cloudVersion: 1 });
  await useKnotworkStore.getState().syncToCloud();
  await waitFor(() => expect(captureMessage).toHaveBeenCalledWith("account refused a save: guest at unknown table", expect.anything()));
  expect(JSON.stringify(captureMessage.mock.calls)).not.toContain("Rowan");
});

test("a wedding stuck waiting for a choice is reported", async () => {
  useKnotworkStore.setState({ cloudStatus: "conflict" });
  await waitFor(() => expect(captureMessage).toHaveBeenCalledWith("account sync waits for a choice: conflict", expect.anything()));
});

// Leaving a page cuts its requests off, and each fails like a lost network.
test("a request cut off by leaving the page is not reported; one that fails on an open page is", async () => {
  const cut = new TypeError("Failed to fetch");
  window.dispatchEvent(new Event("pagehide"));
  reportError(cut, "website link");
  window.dispatchEvent(new Event("pageshow"));
  expect(captureException).not.toHaveBeenCalled();
  reportError(cut, "website link");
  await waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
});
