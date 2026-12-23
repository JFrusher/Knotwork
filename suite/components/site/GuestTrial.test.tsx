// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { newLink, withSecret } from "@/lib/rsvp/settings";

vi.mock("next/navigation", () => ({ usePathname: () => "/website", useRouter: () => ({ push: () => {} }) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useRsvpLinks } = await import("@/lib/rsvp/links");
const { useGuestLink } = await import("@/lib/share/guestLink");
const { SiteBuilder } = await import("./SiteBuilder");

const TOKEN = "0123456789abcdef0123456789abcdef";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the couple reply and find a seat as a guest would, and nothing is sent or changed", async () => {
  const ada = { id: "a", firstName: "Ada", lastName: "Example", knownAs: "", email: "", rsvpStatus: "pending", dietary: "", dietaryRaw: "", entree: "", notes: "", side: "", groupId: null, subgroupId: null, familyId: null, assignedTableId: null, tags: [], plusOneOf: null, gift: "", thankedOn: "" };
  const raw = migrate({ guests: { a: ada }, rsvp: withSecret({ links: { l1: newLink("l1") } }), site: { sections: { seats: { on: true } } } });
  useKnotworkStore.setState({ status: "ready", weddingId: "w", raw, doc: raw, past: [], future: [] });
  useRsvpLinks.setState({ weddingId: "w", links: [{ linkId: "l1", token: TOKEN, key: "k", fingerprint: "", closesAt: null, acceptsLate: false, publishedAt: "2028-01-01T00:00:00Z" }] });
  useGuestLink.setState({ weddingId: "w", link: { token: TOKEN, key: "k", showPlan: false, fingerprint: "", publishedAt: "2028-01-01T00:00:00Z" } });
  const sent = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", sent);
  vi.useFakeTimers({ toFake: ["Date"] });

  render(<ConfirmProvider><SiteBuilder /></ConfirmProvider>);
  sent.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Try it as a guest" }));
  expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: "Your name" }), { target: { value: "Ada" } });
  expect(screen.getByText("No table yet — do ask on the day.")).toBeTruthy();

  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Ada" } });
  fireEvent.click(screen.getByRole("button", { name: "Ada Example" }));
  fireEvent.click(screen.getByLabelText("Yes, I will be there"));
  vi.setSystemTime(Date.now() + 3000);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send my answer" })));

  expect(screen.getByText("This was a practice, so nothing was sent.")).toBeTruthy();
  expect(sent).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().doc).toBe(raw);

  fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
  expect(screen.getByRole("button", { name: /^Edit\s*Gifts$/ })).toBeTruthy();
});
