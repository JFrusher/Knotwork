import { beforeEach, describe, expect, it } from "vitest";
import { mayAsk, useFeedbackAsk } from "./ask";

const DAY = 86_400_000;

describe("asking for feedback", () => {
  beforeEach(() => {
    localStorage.clear();
    useFeedbackAsk.setState({ asking: null });
  });

  it("asks someone never asked, and not again within 30 days", () => {
    const now = Date.parse("2026-12-21T10:00:00Z");
    expect(mayAsk(null, now)).toBe(true);
    expect(mayAsk(new Date(now - 29 * DAY).toISOString(), now)).toBe(false);
    expect(mayAsk(new Date(now - 30 * DAY).toISOString(), now)).toBe(true);
  });

  it("does not ask over the feedback box already open", () => {
    document.body.insertAdjacentHTML("beforeend", '<h2 id="feedback-title"></h2>');
    useFeedbackAsk.getState().ask("save-failed");
    expect(useFeedbackAsk.getState().asking).toBeNull();
    expect(localStorage.getItem("knotwork.feedback.askedAt")).toBeNull();
    document.getElementById("feedback-title")!.remove();
  });

  it("asks once, and a closed ask is not asked again", () => {
    useFeedbackAsk.getState().ask("signin-failed");
    expect(useFeedbackAsk.getState().asking?.heading).toBe("Trouble signing in?");
    useFeedbackAsk.getState().close();
    useFeedbackAsk.getState().ask("save-failed");
    expect(useFeedbackAsk.getState().asking).toBeNull();
  });
});
