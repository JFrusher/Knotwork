import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import type { SiteChange } from "@/lib/assistant/site";

vi.mock("next/navigation", () => ({ usePathname: () => "/website", useRouter: () => ({ push: () => {} }) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useCharis } = await import("@/components/charis/useCharis");
const { ActionCard } = await import("@/components/charis/ActionCard");
const { SiteBuilder } = await import("./SiteBuilder");

const change = (patch: Partial<SiteChange>): SiteChange => ({ do: "words", section: "gifts", entry: "", heading: "", text: "", to: "", ...patch });
const changes = [change({ text: "Your company is plenty." }), change({ do: "remove", section: "know" })];
const steer = { site: changes };
const turn = { id: 7, role: "assistant" as const, text: `Ready.\n[[action:edit-site${changes.map((one) => `|${one.do}>${JSON.stringify(one)}`).join("")}]]` };
const site = () => useKnotworkStore.getState().doc.site;

beforeEach(() => {
  const raw = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  useCharis.setState({ available: true, status: "idle", turns: [turn], site: null });
});
afterEach(cleanup);

test("her changes are drawn on the site before anything is saved, follow the ticks, and go in as one step", async () => {
  render(<ConfirmProvider><SiteBuilder /></ConfirmProvider>);
  const card = render(<ActionCard id="edit-site" steer={steer} turn={7} />);
  const words = () => screen.queryAllByText("Your company is plenty.").length;
  const known = () => screen.queryByRole("heading", { name: "Good to know" });

  expect(screen.getByText(/Nothing is saved yet/)).toBeTruthy();
  expect(words()).toBe(2); // on the page and on the card
  expect(known()).toBeNull();
  expect(site()).toEqual({});

  await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Leave out Good to know" })));
  expect(known()).not.toBeNull();

  // A phone closes her to look: the drawing stays, and so does what was unticked.
  card.unmount();
  expect(words()).toBe(1);
  render(<ActionCard id="edit-site" steer={steer} turn={7} />);
  expect(known()).not.toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "Include Good to know" })));

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Make all 2" })));
  expect(screen.queryByText(/Nothing is saved yet/)).toBeNull();
  expect(site()).toMatchObject({ sections: { gifts: { text: "Your company is plenty." }, know: { on: false } } });
  expect(useKnotworkStore.getState().past).toHaveLength(1);
});

test("a next question, or turning them down, puts the couple's own site back", async () => {
  render(<ConfirmProvider><SiteBuilder /></ConfirmProvider>);
  const card = render(<ActionCard id="edit-site" steer={steer} turn={7} />);
  await act(async () => useCharis.setState({ turns: [...useCharis.getState().turns, { id: 8, role: "user", text: "And?" }] }));
  expect(screen.queryByText(/Nothing is saved yet/)).toBeNull();
  await act(async () => useCharis.setState({ turns: [turn] }));
  expect(screen.getByText(/Nothing is saved yet/)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Not now" })));
  expect(screen.queryByText(/Nothing is saved yet/)).toBeNull();

  // Opened again, she does not bring them back.
  card.unmount();
  render(<ActionCard id="edit-site" steer={steer} turn={7} />);
  expect(screen.queryByText("Your company is plenty.")).toBeNull();
  expect(screen.queryByText(/Nothing is saved yet/)).toBeNull();
});

test("once they stop looking, the page is theirs to edit with her card still open", async () => {
  render(<ConfirmProvider><SiteBuilder /></ConfirmProvider>);
  render(<ActionCard id="edit-site" steer={steer} turn={7} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop looking" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Edit\s*Gifts$/ })));
  await act(async () => fireEvent.change(screen.getByRole("textbox", { name: "Heading" }), { target: { value: "Presents" } }));
  expect(screen.getByRole("textbox", { name: "Heading" })).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("link", { name: "See it on your website first" })));
  expect(screen.getByText(/Nothing is saved yet/)).toBeTruthy();
});
