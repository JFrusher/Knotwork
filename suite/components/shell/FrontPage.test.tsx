import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("./Welcome", () => ({ Welcome: () => <p>welcome</p> }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");
const { FrontPage } = await import("./FrontPage");

afterEach(cleanup);

function show(status: "loading" | "ready" | "error", raw: Record<string, unknown>, weddingId: string | null = null) {
  useKnotworkStore.setState({ status, raw, weddingId });
  render(<FrontPage dashboard={<p>dashboard</p>} />);
}

const empty = () => emptyKnotwork() as unknown as Record<string, unknown>;

test("an empty wedding is welcomed rather than shown six empty cards", () => {
  show("ready", empty());
  expect(screen.getByText("welcome")).toBeTruthy();
  expect(screen.queryByText("dashboard")).toBeNull();
});

test("anything in the wedding brings the dashboard back", () => {
  show("ready", { ...empty(), event: { ...emptyKnotwork().event, coupleNames: "Alex" } });
  expect(screen.getByText("dashboard")).toBeTruthy();
});

test("before the stored wedding is read, the welcome stands in: it is what the server sends a crawler", () => {
  show("loading", empty());
  expect(screen.getByText("welcome")).toBeTruthy();
  expect(screen.queryByText("dashboard")).toBeNull();
});

test("a saved wedding that cannot be read goes to the dashboard, which says so — not a crash", () => {
  show("error", { event: { date: 42 } });
  expect(screen.getByText("dashboard")).toBeTruthy();
});

test("someone on a saved wedding gets its front page, even before anything is in it", () => {
  show("ready", empty(), "w1");
  expect(screen.getByText("dashboard")).toBeTruthy();
});
