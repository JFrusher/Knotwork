// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RsvpPage } from "./RsvpPage";
import { seal, unseal } from "@/lib/share/crypto";
const TOKEN = "0123456789abcdef0123456789abcdef";

vi.mock("@/lib/share/crypto", () => ({ importShareKey: vi.fn(async () => "k"), unseal: vi.fn(), seal: vi.fn(async () => ({ ciphertext: "c1", iv: "i1" })) }));

const form = {
  v: 1, linkId: "l", names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary", intro: "", mode: "named",
  fields: { diet: true, message: true, cantSay: true }, plusOnes: { allowed: 0 }, adultsOnly: false, closesAt: null, acceptsLate: false,
  people: [{ name: "Ada Example", key: "key-ada" }, { name: "Bo Example", key: "key-bo" }],
};
const open = (extra: object = {}, closed = false) => {
  vi.mocked(unseal).mockResolvedValue({ ...form, ...extra });
  const post = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? post(init) : Response.json({ ciphertext: "x", iv: "y", closed }))));
  return post;
};

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "#k=key";
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const answer = async (name: string, then: () => void = () => {}) => {
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: name.slice(0, 4) } });
  fireEvent.click(await screen.findByRole("button", { name }));
  fireEvent.click(await screen.findByLabelText("Yes, I will be there"));
  then();
};

test("a guest finds their name and sends a sealed answer under their own key", async () => {
  const post = open();
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example");
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you, Ada Example/);
  expect(JSON.parse(post.mock.calls[0]![0].body)).toMatchObject({ responseKey: "key-ada", ciphertext: "c1", iv: "i1", proof: expect.stringMatching(/^[0-9a-f]{64}$/) });
  // What was sealed is the answer, and the name is theirs.
  expect(vi.mocked(seal).mock.calls[0]![1]).toMatchObject({ v: 1, name: "Ada Example", status: "yes" });
});

test("an answer sent in a blink is refused with a reason, then goes when sent again", async () => {
  const post = open();
  render(<RsvpPage token={TOKEN} />);
  await answer("Bo Example");
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  expect((await screen.findByRole("alert")).textContent).toContain("too fast");
  expect(post).not.toHaveBeenCalled();
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you/);
  expect(post).toHaveBeenCalledTimes(1);
});

test("a failed send says so and keeps the form", async () => {
  const post = open();
  post.mockResolvedValue(Response.json({ error: "This RSVP has closed. Please ask the couple." }, { status: 403 }));
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example");
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  expect((await screen.findByRole("alert")).textContent).toContain("closed");
  expect(screen.getByRole("button", { name: "Send my answer" })).toBeTruthy();
});

test("the reply-by date is the day it closes where the guest is, not the UTC day", async () => {
  vi.stubEnv("TZ", "America/New_York");
  open({ closesAt: "2099-05-02T03:59:59.000Z" });
  render(<RsvpPage token={TOKEN} />);
  expect(await screen.findByText("Please reply by 1 May 2099.")).toBeTruthy();
  vi.unstubAllEnvs();
});

test("a dietary need typed before changing to no is not sent", async () => {
  open();
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example", () => fireEvent.change(screen.getByLabelText(/what you eat/), { target: { value: "vegan" } }));
  fireEvent.click(screen.getByLabelText("No, I can’t make it"));
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you, Ada Example/);
  expect(vi.mocked(seal).mock.calls[0]![1]).toMatchObject({ status: "no" });
  expect(vi.mocked(seal).mock.calls[0]![1]).not.toHaveProperty("diet");
});

test("after a hard close the form is replaced by a plain message", async () => {
  open({ closesAt: "2020-01-01T00:00:00Z" }, true);
  render(<RsvpPage token={TOKEN} />);
  expect(await screen.findByText("Replies have closed. Please ask the couple.")).toBeTruthy();
  expect(screen.queryByLabelText("Start typing your name")).toBeNull();
});

test("after a soft close the form stays, marked late", async () => {
  open({ acceptsLate: true, closesAt: "2020-01-01T00:00:00Z" }, false);
  render(<RsvpPage token={TOKEN} />);
  expect(await screen.findByText(/it will be marked late/)).toBeTruthy();
  expect(screen.getByLabelText("Start typing your name")).toBeTruthy();
});

test("an open link asks for a name and does not list anyone", async () => {
  open({ mode: "open", people: [] });
  render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Your full name"), { target: { value: "Cy Example" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Cy Example")).toBeTruthy();
});

test("a link without its key, or with a key that does not open it, says so", async () => {
  window.location.hash = "";
  render(<RsvpPage token={TOKEN} />);
  expect(await screen.findByText(/missing the part after the #/)).toBeTruthy();
  cleanup();
  window.location.hash = "#k=key";
  vi.mocked(unseal).mockRejectedValue(new Error("bad"));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ciphertext: "x", iv: "y", closed: false })));
  render(<RsvpPage token={TOKEN} />);
  await waitFor(() => expect(screen.getByText(/could not be opened/)).toBeTruthy());
});

test("with events, a guest answers each one they are invited to and the whole is worked out", async () => {
  const post = open({
    events: [{ id: "cer", name: "Ceremony", when: "2pm" }, { id: "eve", name: "Evening", when: "" }, { id: "rehearsal", name: "Rehearsal dinner", when: "" }],
    people: [{ name: "Ada Example", key: "key-ada", events: ["cer", "eve"] }],
  });
  render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Ada" } });
  fireEvent.click(await screen.findByRole("button", { name: "Ada Example" }));
  // Only the two she is invited to.
  expect(screen.queryByText("Rehearsal dinner")).toBeNull();
  const ceremony = screen.getByRole("group", { name: /Ceremony/ });
  const evening = screen.getByRole("group", { name: "Evening" });
  fireEvent.click(within(ceremony).getByLabelText("Yes, I will be there"));
  fireEvent.click(within(evening).getByLabelText("No, I can’t make it"));
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you/);
  expect(post).toHaveBeenCalledTimes(1);
  expect(vi.mocked(seal).mock.calls[0]![1]).toMatchObject({ status: "yes", events: { cer: "yes", eve: "no" } });
});

test("the couple's questions: a follow-up shows only after its trigger, a required one blocks sending, and a no is never asked", async () => {
  const post = open({
    questions: [
      { id: "how", text: "Are you driving?", help: "", type: "yesno", options: [], required: true, showIf: null, everyone: true },
      { id: "park", text: "Which car park?", help: "", type: "text", options: [], required: true, showIf: { questionId: "how", equals: "Yes" }, everyone: true },
    ],
  });
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example");
  expect(screen.queryByLabelText(/Which car park/)).toBeNull();
  vi.setSystemTime(Date.now() + 10_000);
  expect((screen.getByRole("button", { name: "Send my answer" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(await screen.findByLabelText(/Which car park/), { target: { value: "North" } });
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you/);
  expect(post).toHaveBeenCalledTimes(1);
  expect(vi.mocked(seal).mock.calls.at(-1)![1]).toMatchObject({ answers: { how: "Yes", park: "North" } });
});

test("a household's own link lists that household's people, and lets the next one answer after the first", async () => {
  window.location.hash = "#k=key&h=f1";
  const post = open({
    people: [
      { name: "Ada Example", key: "key-ada", household: "f1" },
      { name: "Bo Example", key: "key-bo", household: "f1" },
      { name: "Cy Other", key: "key-cy", household: "f2" },
    ],
  });
  render(<RsvpPage token={TOKEN} />);
  fireEvent.click(await screen.findByRole("button", { name: "Ada Example" }));
  expect(screen.queryByLabelText("Start typing your name")).toBeNull();
  fireEvent.click(screen.getByLabelText("Yes, I will be there"));
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  fireEvent.click(await screen.findByRole("button", { name: "Answer for someone else in your household" }));
  expect(await screen.findByRole("button", { name: "Bo Example" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cy Other" })).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

test("a personal link opens on that guest, who can still say it is not them", async () => {
  window.location.hash = "#k=key&h=fam&p=key-bo";
  open();
  render(<RsvpPage token={TOKEN} />);
  expect(await screen.findByText("Bo Example")).toBeTruthy();
  expect(screen.queryByLabelText("Start typing your name")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Not you?" }));
  expect(await screen.findByLabelText("Start typing your name")).toBeTruthy();
});

test("one event is still sent by id, and a no sends no plus-ones", async () => {
  const post = open({ events: [{ id: "cer", name: "Ceremony", when: "" }], plusOnes: { allowed: 1 } });
  render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Ada" } });
  fireEvent.click(await screen.findByRole("button", { name: "Ada Example" }));
  fireEvent.click(await screen.findByLabelText("Yes, I will be there"));
  fireEvent.click(screen.getByRole("button", { name: "Add a guest" }));
  fireEvent.click(screen.getByLabelText("No, I can’t make it"));
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: "Send my answer" }));
  await screen.findByText(/Thank you/);
  const sealed = vi.mocked(seal).mock.calls[0]![1] as Record<string, unknown>;
  expect(sealed).toMatchObject({ status: "no", events: { cer: "no" } });
  expect(sealed["plusOnes"]).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(1);
});

test("Not you? starts the next person clean", async () => {
  open({ fields: { diet: true, message: true, cantSay: true } });
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example");
  fireEvent.change(await screen.findByLabelText(/what you eat/), { target: { value: "vegan" } });
  fireEvent.click(screen.getByRole("button", { name: "Not you?" }));
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Bo E" } });
  fireEvent.click(await screen.findByRole("button", { name: "Bo Example" }));
  fireEvent.click(await screen.findByLabelText("Yes, I will be there"));
  expect((screen.getByLabelText(/what you eat/) as HTMLTextAreaElement).value).toBe("");
});
