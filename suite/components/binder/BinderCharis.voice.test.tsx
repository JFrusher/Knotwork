import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  cancel: vi.fn(),
  hush: vi.fn(),
  onFinal: (_text: string) => {},
  /** What she is saying, and the function to call when she has finished. */
  finish: null as null | (() => void),
  said: [] as string[],
  supported: true,
  listening: false,
  transcript: "",
}));

vi.mock("@/components/charis/useVoice", () => ({
  useVoice: (onFinal: (text: string) => void) => {
    mocks.onFinal = onFinal;
    return { supported: mocks.supported, listening: mocks.listening, transcript: mocks.transcript, level: 0.5, start: mocks.start, stop: mocks.stop, cancel: mocks.cancel };
  },
}));
vi.mock("@/components/charis/useSpeech", () => ({
  useSpeech: () => ({
    say: (text: string, after?: () => void) => {
      mocks.said.push(text);
      mocks.finish = after ?? null;
    },
    hush: mocks.hush,
  }),
}));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useCharis } = await import("@/components/charis/useCharis");
const { BinderCharis } = await import("./BinderCharis");

afterEach(() => {
  cleanup();
  useCharis.setState({ turns: [], status: "idle" });
  mocks.start.mockClear();
  mocks.stop.mockClear();
  mocks.cancel.mockClear();
  mocks.said.length = 0;
  mocks.finish = null;
  mocks.supported = true;
  mocks.listening = false;
  mocks.transcript = "";
});

/** The model answers: her words land as the last turn. */
const answering = () =>
  vi.fn(async () => {
    useCharis.setState({
      turns: [
        { id: 1, role: "user", text: "Where is Box 3?" },
        { id: 2, role: "assistant", text: "Box 3 is on the lawn." },
      ],
      status: "idle",
    });
  });

function open() {
  const raw = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  useCharis.setState({ ask: answering() });
  render(<BinderCharis />);
}

test("a question asked aloud is answered aloud, and she then listens for the next", async () => {
  open();
  await act(async () => mocks.onFinal("Where is Box 3?"));
  expect(mocks.said).toEqual(["Box 3 is on the lawn."]);
  expect(mocks.start).not.toHaveBeenCalled();
  act(() => mocks.finish?.());
  expect(mocks.start).toHaveBeenCalledTimes(1);
});

test("a typed question is not read out, and she does not start listening", async () => {
  open();
  fireEvent.change(screen.getByLabelText("Ask Charis"), { target: { value: "Where is Box 3?" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask" })));
  expect(mocks.said).toEqual([]);
  expect(mocks.start).not.toHaveBeenCalled();
});

test("tapping the mic while she is still speaking ends it: she does not listen again", async () => {
  open();
  await act(async () => mocks.onFinal("Where is Box 3?"));
  fireEvent.click(screen.getByRole("button", { name: "Talk to Charis" }));
  expect(mocks.hush).toHaveBeenCalled();
  // The tap itself starts listening once; her old answer finishing must not start it a second time.
  mocks.start.mockClear();
  act(() => mocks.finish?.());
  expect(mocks.start).not.toHaveBeenCalled();
});

test("the mic is a microphone, and stays one while she thinks, so only the answer row spins", async () => {
  open();
  useCharis.setState({ status: "thinking", turns: [{ id: 1, role: "user", text: "Who should I ring?" }, { id: 2, role: "assistant", text: "" }] });
  const mic = await screen.findByRole("button", { name: "Talk to Charis" });
  expect(mic.querySelector(".lucide-mic")).not.toBeNull();
  expect(mic.querySelector("svg[viewBox='0 0 32 32']")).toBeNull();
});

test("a browser without speech recognition says so instead of hiding the mic", () => {
  mocks.supported = false;
  open();
  expect(screen.queryByRole("button", { name: "Talk to Charis" })).toBeNull();
  expect(screen.getByText("Talking to Charis needs Chrome, Edge or Safari.")).toBeTruthy();
});

test("while the mic is open the Charis mark hovers mid-screen with the words as they come", () => {
  open();
  expect(screen.queryByTestId("listening-orb")).toBeNull();
  cleanup();
  mocks.listening = true;
  mocks.transcript = "Where is Box 3";
  open();
  const orb = screen.getByTestId("listening-orb");
  expect(orb.textContent).toContain("Where is Box 3");
  expect(orb.querySelector("svg[viewBox='0 0 32 32']")).not.toBeNull();
});

test("a quick tap on the mic starts listening and lets go without stopping", () => {
  open();
  const mic = screen.getByRole("button", { name: "Talk to Charis" });
  fireEvent.pointerDown(mic);
  fireEvent.pointerUp(mic);
  expect(mocks.start).toHaveBeenCalledTimes(1);
  expect(mocks.stop).not.toHaveBeenCalled();
});

test("holding the mic talks until let go", () => {
  open();
  const mic = screen.getByRole("button", { name: "Talk to Charis" });
  const now = vi.spyOn(Date, "now").mockReturnValue(1000);
  fireEvent.pointerDown(mic);
  now.mockReturnValue(1600);
  fireEvent.pointerUp(mic);
  now.mockRestore();
  expect(mocks.start).toHaveBeenCalledTimes(1);
  expect(mocks.stop).toHaveBeenCalledTimes(1);
});

test("a long press cannot select the mic icon or open a menu", () => {
  open();
  const mic = screen.getByRole("button", { name: "Talk to Charis" });
  expect(mic.className).toContain("select-none");
  expect(fireEvent.contextMenu(mic)).toBe(false);
});

test("opening the report box closes the mic without sending what it heard, and she stays quiet", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  open();
  await act(async () => mocks.onFinal("Where is Box 3?"));
  mocks.hush.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Not what you wanted? Tell us" }));
  expect(mocks.cancel).toHaveBeenCalled();
  expect(mocks.hush).toHaveBeenCalled();
  act(() => mocks.finish?.());
  expect(mocks.start).not.toHaveBeenCalled();
});
