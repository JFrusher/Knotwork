// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HelperPage } from "./HelperPage";
import { unseal } from "@/lib/share/crypto";

vi.mock("@/lib/share/crypto", () => ({ importShareKey: vi.fn(), unseal: vi.fn() }));
vi.mock("@/lib/offline", () => ({ keepForOffline: vi.fn() }));
const sheet = {
  wedding: { names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary" },
  helper: { name: "Ines", team: "" }, day: [], jobs: [], boxes: [], shots: [], crew: [],
};
const publishedAt = "2026-10-07T12:00:00Z";
const key = "knotwork.helper.token";
beforeEach(() => { localStorage.clear(); window.location.hash = "#k=key"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

test.each([null, {}, { ...sheet, shots: [{}] }])("invalid decrypted data uses the opening error and is never cached: %j", async (invalid) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ publishedAt })));
  vi.mocked(unseal).mockResolvedValue(invalid);
  render(<HelperPage token="token" />);
  expect(await screen.findByText(/This link could not be opened/)).toBeTruthy();
  expect(localStorage.getItem(key)).toBeNull();
});

test.each(["{", "null", JSON.stringify({ sheet: {} , publishedAt }), JSON.stringify({ sheet, publishedAt: "bad-date" })])("invalid cached data uses the opening error: %s", async (stored) => {
  localStorage.setItem(key, stored);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<HelperPage token="token" />);
  expect(await screen.findByText(/This link could not be opened/)).toBeTruthy();
});

test.each([false, true])("valid sheets open online and offline (offline: %s)", async (offline) => {
  localStorage.setItem(key, JSON.stringify({ sheet, publishedAt }));
  vi.stubGlobal("fetch", offline ? vi.fn().mockRejectedValue(new Error("offline")) : vi.fn().mockResolvedValue(Response.json({ publishedAt })));
  vi.mocked(unseal).mockResolvedValue(sheet);
  render(<HelperPage token="token" />);
  expect(await screen.findByRole("heading", { name: "Alex & Sam" })).toBeTruthy();
  if (offline) expect(screen.getByRole("status").textContent).toContain("No signal");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ sheet, publishedAt });
});

test("a missing offline copy retains the no-signal message", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<HelperPage token="token" />);
  expect(await screen.findByText(/this link has not been opened on this phone before/)).toBeTruthy();
});

test.each([429, 500])("a server answering %i keeps the offline copy and shows it", async (status) => {
  localStorage.setItem(key, JSON.stringify({ sheet, publishedAt }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
  render(<HelperPage token="token" />);
  expect(await screen.findByRole("heading", { name: "Alex & Sam" })).toBeTruthy();
  expect(localStorage.getItem(key)).not.toBeNull();
});

test("a server in trouble is not called no signal, and ticking stays on", async () => {
  const withJob = { ...sheet, jobs: [{ id: "job-1", label: "Bring the rings", when: "13:00–13:30", where: "", who: [] }] };
  localStorage.setItem(key, JSON.stringify({ sheet: withJob, publishedAt }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
  render(<HelperPage token="token" />);
  expect((await screen.findByRole("status")).textContent).toContain("could not be refreshed");
  expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(false);
});

test("a first visit that hit trouble opens at the next refresh", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("{}", { status: 500 })).mockResolvedValue(Response.json({ publishedAt, ticks: [] })));
  vi.mocked(unseal).mockResolvedValue(sheet);
  render(<HelperPage token="token" />);
  expect(await screen.findByText(/could not be opened just now/)).toBeTruthy();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await screen.findByRole("heading", { name: "Alex & Sam" })).toBeTruthy();
  vi.useRealTimers();
});

test("a link taken down drops the copy", async () => {
  localStorage.setItem(key, JSON.stringify({ sheet, publishedAt }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 404 })));
  render(<HelperPage token="token" />);
  expect(await screen.findByText(/This link is not live/)).toBeTruthy();
  expect(localStorage.getItem(key)).toBeNull();
});

test("a tick is sent, shows at once, and is taken back when it does not save", async () => {
  const withJob = { ...sheet, jobs: [{ id: "job-1", label: "Bring the rings", when: "13:00–13:30", where: "", who: [] }] };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ publishedAt, ticks: [] }))
    .mockResolvedValueOnce(Response.json({ ticks: ["job-1"] }))
    .mockRejectedValueOnce(new Error("offline"));
  vi.stubGlobal("fetch", fetch);
  vi.mocked(unseal).mockResolvedValue(withJob);
  render(<HelperPage token="token" />);
  const box = (await screen.findByRole("checkbox", { name: "Bring the rings: done" })) as HTMLInputElement;
  fireEvent.click(box);
  await waitFor(() => expect(box.checked).toBe(true));
  expect(fetch).toHaveBeenLastCalledWith("/api/helpers/token", expect.objectContaining({ method: "POST", body: JSON.stringify({ item: "job-1", done: true }) }));
  fireEvent.click(box);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(box.checked).toBe(true);
});
