import { expect, test } from "vitest";
import { newClient, type Client } from "./clients";
import { listHandler, removeHandler, saveHandler } from "./handlers";
import { memoryStore } from "./store";

const noFiles = async () => {};

test("a record is saved, replaced by its id, listed only to its owner and removed", async () => {
  const store = memoryStore();
  const client = { ...newClient(null, "Gus & Hal"), account: "pat" };
  expect((await saveHandler(store, "pat", client)).status).toBe(200);
  const noted = { ...client, version: 1, content: { ...client.content, notes: "Met in December" } };
  await saveHandler(store, "pat", noted);

  expect((await listHandler(store, "pat")).body).toEqual({ clients: [{ id: client.id, weddingId: null, version: 2, content: noted.content }] });
  expect((await listHandler(store, "sam")).body).toEqual({ clients: [] });
  expect((await removeHandler(store, "sam", { id: client.id, version: 2, account: "sam" }, noFiles)).status).toBe(409);
  expect((await removeHandler(store, "pat", { id: client.id, version: 2, account: "pat" }, noFiles)).status).toBe(200);
});

test("an enquiry needs a name, and money cannot be negative", async () => {
  const store = memoryStore();
  expect((await saveHandler(store, "pat", { ...newClient(null, " "), account: "pat" })).status).toBe(400);
  const client = { ...newClient(null, "Gus & Hal"), account: "pat" };
  client.content.commission = -1;
  expect((await saveHandler(store, "pat", client)).status).toBe(400);
});

test("a save from a page opened under another account is refused, not filed under this one", async () => {
  const store = memoryStore();
  // Pat's page, still open after another tab signed in as Sam.
  const reply = await saveHandler(store, "sam", { ...newClient(null, "Gus & Hal"), account: "pat" });
  expect(reply.status).toBe(409);
  expect((await listHandler(store, "sam")).body).toEqual({ clients: [] });
});

test("an older tab cannot write over newer notes, or bring back a deleted record", async () => {
  const store = memoryStore();
  const first = (await saveHandler(store, "pat", { ...newClient(null, "Gus & Hal"), account: "pat" })).body as { client: Client };
  const older = { ...first.client, account: "pat" };
  await saveHandler(store, "pat", { ...older, content: { ...older.content, notes: "Paid the deposit" } });

  expect((await saveHandler(store, "pat", { ...older, content: { ...older.content, notes: "stale" } })).status).toBe(409);
  expect((await listHandler(store, "pat")).body).toMatchObject({ clients: [{ content: { notes: "Paid the deposit" } }] });

  // Nor delete what it never showed.
  expect((await removeHandler(store, "pat", { id: older.id, version: 1, account: "pat" }, noFiles)).status).toBe(409);
  expect((await removeHandler(store, "pat", { id: older.id, version: 2, account: "pat" }, noFiles)).status).toBe(200);
  expect((await saveHandler(store, "pat", older)).status).toBe(409);
  expect((await listHandler(store, "pat")).body).toEqual({ clients: [] });
});

test("a record whose files cannot be removed stays, and a stale tab removes none", async () => {
  const store = memoryStore();
  const client = { ...newClient(null, "Gus & Hal"), account: "pat" };
  await saveHandler(store, "pat", client);
  const gone: string[] = [];
  const stale = await removeHandler(store, "pat", { id: client.id, version: 9, account: "pat" }, async (id) => void gone.push(id));
  expect(stale.status).toBe(409);
  expect(gone).toEqual([]);
  const failed = removeHandler(store, "pat", { id: client.id, version: 1, account: "pat" }, () => Promise.reject(new Error("storage down")));
  await expect(failed).rejects.toThrow("storage down");
  expect((await listHandler(store, "pat")).body).toMatchObject({ clients: [{ id: client.id }] });
});
