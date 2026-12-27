import { expect, test, vi } from "vitest";
import { migrate } from "@jfrusher/knotwork";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useStore } = await import("./store");

test("an edit in Delegation leaves everything else in the crew alone", () => {
  const plan = [{ id: "line-1", what: "Flowers", amount: 1200 }];
  const raw = { crew: { teams: [], people: [], jobs: [], budget: 15000, plan, errandsDone: ["errand-1"], later: "kept" } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });

  useStore.getState().addTeam({ name: "Fern" });

  expect(useKnotworkStore.getState().raw["crew"]).toMatchObject({ plan, errandsDone: ["errand-1"], later: "kept", budget: 15000 });
});
