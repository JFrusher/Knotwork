// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { keptFetch } from "./keptFetch";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const answers = (response: () => Response) => vi.stubGlobal("fetch", vi.fn(async () => response()));
const noSignal = () => vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

test("what was read once is still there with no signal", async () => {
  answers(() => new Response('{"a":1}'));
  await keptFetch("/api/share/t");
  noSignal();
  expect(await (await keptFetch("/api/share/t")).json()).toEqual({ a: 1 });
});

test("a link taken down takes the kept copy with it", async () => {
  answers(() => new Response('{"a":1}'));
  await keptFetch("/api/share/t");
  answers(() => new Response("", { status: 404 }));
  expect((await keptFetch("/api/share/t")).status).toBe(404);
  noSignal();
  await expect(keptFetch("/api/share/t")).rejects.toThrow("Failed to fetch");
});

test("a busy server is answered from the copy, and a page taken down takes its parts", async () => {
  answers(() => new Response('{"a":1}'));
  await keptFetch("/api/site/t");
  await keptFetch("/api/site/t/photo");
  answers(() => new Response("", { status: 429 }));
  expect(await (await keptFetch("/api/site/t")).json()).toEqual({ a: 1 });
  answers(() => new Response("", { status: 404 }));
  await keptFetch("/api/site/t");
  expect(Object.keys(localStorage)).toEqual([]);
});
