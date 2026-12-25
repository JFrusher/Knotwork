// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Overview } from "./Overview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

vi.mock("./TourButtons", () => ({ TakeTheTour: () => null }));
vi.mock("./SignOff", () => ({ SignOff: () => null }));
vi.mock("./Questions", () => ({ Questions: () => null }));
vi.mock("./SharedFiles", () => ({ SharedFiles: () => null }));

afterEach(cleanup);

test("a couple signed in is not told this browser holds the only copy", () => {
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", cloudStatus: "idle" });
  render(<Overview />);
  expect(screen.queryByText(/only copy/)).toBeNull();
  expect(screen.getByText(/your account is up to date/)).toBeTruthy();
});

// Signed out, or refused: the wedding still remembers its account, but nothing is being sent there.
test("with syncing off, a wedding from an account is told this browser holds the only copy", () => {
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", cloudStatus: "disabled" });
  render(<Overview />);
  expect(screen.getByText(/only copy/)).toBeTruthy();
});

test("without an account the backup warning stays", () => {
  useKnotworkStore.setState({ status: "ready", weddingId: null });
  render(<Overview />);
  expect(screen.getByText(/only copy/)).toBeTruthy();
});
