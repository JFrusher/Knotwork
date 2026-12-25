// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => async () => true }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { SharedFiles } = await import("./SharedFiles");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the line under Shared files reads right to the planner and the couple alike", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ planned: true, files: [] }));
  useKnotworkStore.setState({ weddingId: "w1" });
  render(<SharedFiles />);
  expect(await screen.findByText(/^Shared between the couple and their planner\./)).toBeTruthy();
});
