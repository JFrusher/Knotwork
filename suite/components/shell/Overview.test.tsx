// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Overview } from "./Overview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

vi.mock("./TourButtons", () => ({ TakeTheTour: () => null }));

afterEach(cleanup);

test("a couple signed in is not told this browser holds the only copy", () => {
  useKnotworkStore.setState({ status: "ready", weddingId: "w1" });
  render(<Overview />);
  expect(screen.queryByText(/only copy/)).toBeNull();
  expect(screen.getByText(/your account is up to date/)).toBeTruthy();
});

test("without an account the backup warning stays", () => {
  useKnotworkStore.setState({ status: "ready", weddingId: null });
  render(<Overview />);
  expect(screen.getByText(/only copy/)).toBeTruthy();
});
