// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { newGuest } from "@/lib/model/factories";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { newLink, readEvents, readQuestions, readRsvp } from "@/lib/rsvp/settings";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { RsvpLinkCard } from "./RsvpLinkCard";
import { RsvpSetup } from "./RsvpSetup";

vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void settle(undefined),
}));
vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({}) }));

const doc = migrate({ guests: { ada: newGuest({ id: "ada", firstName: "Ada", lastName: "Example" }) } });
const put = vi.fn();

beforeEach(() => {
  // jsdom has no dialogs; an open one is all this needs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  useKnotworkStore.setState({ status: "ready", cloudStatus: "idle", cloudError: null, weddingId: "w1", doc, raw: doc as unknown as Record<string, unknown> });
  useRsvpLinks.setState({ weddingId: "w1", links: [], answers: [], problem: null });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    put(JSON.parse(String(init!.body)));
    return Response.json({ token: "0".repeat(32), publishedAt: "2026-12-21T22:00:00Z" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("the couple can go from Start to a live link, then change it", async () => {
  render(<ConfirmProvider><RsvpSetup open onClose={() => {}} /></ConfirmProvider>);
  press("Start");
  fireEvent.change(screen.getByLabelText("Who is it for"), { target: { value: "a" } });
  press("Next");
  press("Name, or ask to be added");
  press("Next");
  fireEvent.click(screen.getByLabelText("Allow a plus-one"));
  press("Next");
  press("Add an event");
  fireEvent.change(screen.getByLabelText("Event"), { target: { value: "Evening" } });
  press("Next");
  press("Next");
  fireEvent.change(screen.getByLabelText("Reply by (optional)"), { target: { value: "2099-05-01" } });
  press("Next");
  press("Add them for me");
  press("Make my link");

  expect(await screen.findByRole("button", { name: "Make another link" })).toBeTruthy();
  const saved = useKnotworkStore.getState().doc;
  const [link] = Object.values(readRsvp(saved).links);
  expect(link).toMatchObject({ scope: { kind: "side", side: "a" }, mode: "named-or-ask", apply: "straight", plusOnes: { allowed: 1 } });
  expect(readEvents(saved)).toMatchObject([{ name: "Evening" }]);
  expect(readQuestions(saved)).toEqual([]);
  expect(put.mock.calls[0]![0]).toMatchObject({ weddingId: "w1", linkId: link!.id });

  // The logo is on the code until it is ticked off, and covers it only when the code can spare the room.
  const code = () => screen.getByRole("img", { name: "QR code for the RSVP link" });
  const withLogo = code().querySelector("path")!.getAttribute("d");
  expect(code().querySelector("[data-logo]")).not.toBeNull();
  fireEvent.click(screen.getByLabelText("Knotwork logo in the middle"));
  expect(code().querySelector("[data-logo]")).toBeNull();
  expect(code().querySelector("path")!.getAttribute("d")).not.toBe(withLogo);

  press("Change my answers");
  expect((screen.getByLabelText("Who is it for") as HTMLSelectElement).value).toBe("a");
});

test("a wedding date that has passed is said before a link is made, since the link would open to nobody", () => {
  const past = { ...doc, event: { ...doc.event, date: "2020-06-01" } };
  useKnotworkStore.setState({ doc: past, raw: past as unknown as Record<string, unknown> });
  render(<ConfirmProvider><RsvpSetup open onClose={() => {}} /></ConfirmProvider>);
  expect(screen.getByRole("alert").textContent).toContain("1 June 2020, which has passed");
  expect(screen.getByRole("link", { name: "Change the date in Settings" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
});

test("a wedding that is not saving to the account is said before a link is made, and stops one half made", () => {
  render(<ConfirmProvider><RsvpSetup open onClose={() => {}} /></ConfirmProvider>);
  press("Start");
  for (let i = 0; i < 6; i++) press("Next");
  act(() => useKnotworkStore.setState({ cloudStatus: "conflict" }));
  expect(screen.getByRole("alert").textContent).toContain("Choose which to keep.");
  expect((screen.getByRole("button", { name: "Make my link" }) as HTMLButtonElement).disabled).toBe(true);
  for (let i = 0; i < 6; i++) press("Back");
  press("Cancel");
  expect(screen.getByRole("alert").textContent).toContain("not saving to your account");
  expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
});

test("each household has its own QR code, one open at a time, and a way to print an invitation each", () => {
  const families = { f: { id: "f", name: "Example", memberIds: ["ada"] }, h: { id: "h", name: "Sample", memberIds: ["ben"] } };
  const home = migrate({
    guests: {
      ada: { ...newGuest({ id: "ada", firstName: "Ada", lastName: "Example" }), familyId: "f" },
      ben: { ...newGuest({ id: "ben", firstName: "Ben", lastName: "Sample" }), familyId: "h" },
    },
    seating: { families },
  });
  useKnotworkStore.setState({ doc: home, raw: home as unknown as Record<string, unknown> });
  const link = { linkId: "all", token: "tok", key: "key", fingerprint: "f", closesAt: null, acceptsLate: false, publishedAt: "2026-12-01T00:00:00Z" };
  render(<RsvpLinkCard settings={newLink("all")} link={link} onChange={() => {}} onTakeDown={() => {}} />);

  press("Personal links for each household");
  const [first, second] = screen.getAllByRole("button", { name: "QR code" });
  fireEvent.click(first!);
  expect(screen.getByRole("img", { name: "QR code for the Example link" })).toBeTruthy();
  fireEvent.click(second!);
  expect(screen.getByRole("img", { name: "QR code for the Sample link" })).toBeTruthy();
  expect(screen.queryByRole("img", { name: "QR code for the Example link" })).toBeNull();
  expect(screen.getByRole("link", { name: "Print an invitation for each household" }).getAttribute("href")).toBe("/stationery?piece=invitation-household");
});

test("taking a link down with a reply still waiting says why it stays up", () => {
  const link = { linkId: "all", token: "tok", key: "key", fingerprint: "f", closesAt: null, acceptsLate: false, publishedAt: "2026-12-01T00:00:00Z" };
  useRsvpLinks.setState({ links: [link], answers: [{ linkId: "all", appliedAt: null } as never] });
  render(<ConfirmProvider><RsvpSetup open onClose={() => {}} /></ConfirmProvider>);
  press("Take it down");
  expect(screen.getByRole("alert").textContent).toContain("not in your guest list yet");
});
