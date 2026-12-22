import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { useSiteLink } = await import("@/lib/site/link");
const { ToolsTab } = await import("./ToolsTab");

afterEach(cleanup);

test("while the website is live, it says that removing the tool leaves it up", () => {
  render(<ToolsTab />);
  expect(screen.queryByText(/removing the tool leaves it up/)).toBeNull();
  act(() => useSiteLink.setState({ link: { token: "t", key: "k", fingerprint: "f", photoId: null, publishedAt: "2027-01-01" } }));
  expect(screen.getByText(/removing the tool leaves it up/)).toBeTruthy();
});
