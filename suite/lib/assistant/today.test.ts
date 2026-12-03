import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { nowNext } from "./today";

const doc = migrate({
  ...emptyKnotwork(),
  timeline: {
    blocks: [
      { id: "b1", label: "Ceremony", location: "St Mary's", anchorMin: 840, durationMin: 60 },
      { id: "b2", label: "Drinks", anchorMin: 900, durationMin: 90 },
    ],
  },
  crew: { people: [{ id: "p1", name: "Jo" }], jobs: [{ id: "j1", blockId: "b2", label: "Hand out drinks", personIds: ["p1"] }] },
});

describe("now and next", () => {
  it("says what is on and what follows, with who is on each job", () => {
    const { now, next } = nowNext(doc, 14 * 60 + 30);
    expect(now?.label).toBe("Ceremony");
    expect(next).toMatchObject({ label: "Drinks", jobs: [{ job: "Hand out drinks", who: ["Jo"] }] });
  });

  it("has nothing on before it starts, and nothing next once it is over", () => {
    expect(nowNext(doc, 600).now).toBeNull();
    expect(nowNext(doc, 600).next?.label).toBe("Ceremony");
    expect(nowNext(doc, 23 * 60)).toEqual({ now: null, next: null });
  });
});
