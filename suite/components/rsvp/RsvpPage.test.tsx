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

const HOUSE = {
  people: [
    { name: "Ada Example", key: "key-ada", household: "f1" },
    { name: "Bo Example", key: "key-bo", household: "f1" },
    { name: "Cy Other", key: "key-cy", household: "f2" },
  ],
};
const personOf = (name: string) => within(screen.getByRole("group", { name }));
const sendNow = (button: string) => {
  vi.setSystemTime(Date.now() + 10_000);
  fireEvent.click(screen.getByRole("button", { name: button }));
};
const sealedNames = () => vi.mocked(seal).mock.calls.map((call) => (call[1] as { name: string }).name);

test("a household's own link answers for everyone in it at once, and for nobody else", async () => {
  window.location.hash = "#k=key&h=f1";
  const post = open(HOUSE);
  render(<RsvpPage token={TOKEN} />);
  await screen.findByRole("group", { name: "Ada Example" });
  expect(screen.queryByRole("group", { name: "Cy Other" })).toBeNull();
  fireEvent.click(personOf("Ada Example").getByLabelText("Yes, I will be there"));
  fireEvent.click(personOf("Bo Example").getByLabelText("No, I can’t make it"));
  fireEvent.change(screen.getByLabelText(/message for the couple/), { target: { value: "Hello" } });
  sendNow("Send our answers");
  await screen.findByText("Thank you, Ada Example and Bo Example");
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls.map((call) => JSON.parse(call[0].body).responseKey)).toEqual(["key-ada", "key-bo"]);
  // One message, said once.
  expect(vi.mocked(seal).mock.calls.map((call) => (call[1] as { message?: string }).message)).toEqual(["Hello", undefined]);
});

test("someone left blank is not answered for, and can be later without sending the others again", async () => {
  window.location.hash = "#k=key&h=f1";
  open(HOUSE);
  render(<RsvpPage token={TOKEN} />);
  await screen.findByRole("group", { name: "Ada Example" });
  fireEvent.click(personOf("Ada Example").getByLabelText("Yes, I will be there"));
  sendNow("Send our answers");
  expect(await screen.findByText("Still to answer: Bo Example.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Answer for the others" }));
  fireEvent.click(personOf("Bo Example").getByLabelText("Yes, I will be there"));
  sendNow("Send our answers");
  await screen.findByText("Thank you, Bo Example");
  expect(sealedNames()).toEqual(["Ada Example", "Bo Example"]);
});

test("after a send that failed partway, pressing again sends only what did not arrive", async () => {
  window.location.hash = "#k=key&h=f1";
  const post = open(HOUSE);
  post.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ error: "No signal." }, { status: 500 }));
  render(<RsvpPage token={TOKEN} />);
  await screen.findByRole("group", { name: "Ada Example" });
  fireEvent.click(personOf("Ada Example").getByLabelText("Yes, I will be there"));
  fireEvent.click(personOf("Bo Example").getByLabelText("Yes, I will be there"));
  sendNow("Send our answers");
  expect((await screen.findByRole("alert")).textContent).toBe("The answer for Bo Example did not send. No signal.");
  post.mockResolvedValue(Response.json({}));
  sendNow("Send our answers");
  await screen.findByText("Thank you, Bo Example");
  expect(sealedNames()).toEqual(["Ada Example", "Bo Example", "Bo Example"]);
});

test("coming back shows what was sent, and there is nothing to send until it changes", async () => {
  open();
  const first = render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example", () => fireEvent.change(screen.getByLabelText(/what you eat/), { target: { value: "vegan " } }));
  sendNow("Send my answer");
  await screen.findByText(/Thank you, Ada Example/);
  first.unmount();

  render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Ada" } });
  fireEvent.click(await screen.findByRole("button", { name: "Ada Example" }));
  expect((screen.getByLabelText("Yes, I will be there") as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText(/what you eat/) as HTMLTextAreaElement).value).toBe("vegan");
  const button = screen.getByRole("button", { name: "Send my answer" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("No, I can’t make it"));
  expect(button.disabled).toBe(false);
});

test("on a shared phone, the next person typed in does not see the last one's answer", async () => {
  open({ mode: "open", people: [] });
  render(<RsvpPage token={TOKEN} />);
  const typed = async (name: string) => {
    fireEvent.change(await screen.findByLabelText("Your full name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  };
  await typed("Cy Example");
  fireEvent.click(screen.getByLabelText("Yes, I will be there"));
  fireEvent.change(screen.getByLabelText(/what you eat/), { target: { value: "coeliac" } });
  sendNow("Send my answer");
  fireEvent.click(await screen.findByRole("button", { name: "Change an answer" }));
  fireEvent.click(screen.getByRole("button", { name: "Not you?" }));
  await typed("Di Example");
  expect((screen.getByLabelText("Yes, I will be there") as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByText(/This is what you sent/)).toBeNull();
});

test("a message written for a later answer goes with that one, not a sent one", async () => {
  window.location.hash = "#k=key&h=f1";
  open(HOUSE);
  render(<RsvpPage token={TOKEN} />);
  await screen.findByRole("group", { name: "Ada Example" });
  fireEvent.click(personOf("Ada Example").getByLabelText("Yes, I will be there"));
  sendNow("Send our answers");
  fireEvent.click(await screen.findByRole("button", { name: "Answer for the others" }));
  // Coming back, the way there is still offered.
  expect(screen.getByRole("link", { name: "Directions" })).toBeTruthy();
  fireEvent.click(personOf("Bo Example").getByLabelText("Yes, I will be there"));
  fireEvent.change(screen.getByLabelText(/message for the couple/), { target: { value: "See you" } });
  sendNow("Send our answers");
  await screen.findByText("Thank you, Bo Example");
  expect(sealedNames()).toEqual(["Ada Example", "Bo Example"]);
  expect((vi.mocked(seal).mock.calls[1]![1] as { message?: string }).message).toBe("See you");
});

test("a guest who is coming is offered the day for their calendar and the way there; one who is not, neither", async () => {
  open();
  render(<RsvpPage token={TOKEN} />);
  await answer("Ada Example");
  sendNow("Send my answer");
  const calendar = await screen.findByRole("link", { name: "Add to calendar" });
  expect(decodeURIComponent(calendar.getAttribute("href")!)).toContain("DTSTART;VALUE=DATE:20280601");
  expect(screen.getByRole("link", { name: "Directions" }).getAttribute("href")).toContain("The%20Old%20Granary");
  cleanup();

  render(<RsvpPage token={TOKEN} />);
  fireEvent.change(await screen.findByLabelText("Start typing your name"), { target: { value: "Bo E" } });
  fireEvent.click(await screen.findByRole("button", { name: "Bo Example" }));
  fireEvent.click(screen.getByLabelText("No, I can’t make it"));
  sendNow("Send my answer");
  await screen.findByText(/Thank you, Bo Example/);
  expect(screen.queryByRole("link", { name: "Add to calendar" })).toBeNull();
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
