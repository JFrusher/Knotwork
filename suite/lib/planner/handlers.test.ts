import { expect, test } from "vitest";
import { newClient } from "./clients";
import { listHandler, removeHandler, saveHandler } from "./handlers";
import { memoryStore } from "./store";

test("a record is saved, replaced by its id, listed only to its owner and removed", async () => {
  const store = memoryStore();
  const client = newClient(null, "Gus & Hal");
  expect((await saveHandler(store, "pat", client)).status).toBe(200);
  await saveHandler(store, "pat", { ...client, content: { ...client.content, notes: "Met in December" } });

  expect((await listHandler(store, "pat")).body).toEqual({ clients: [{ ...client, content: { ...client.content, notes: "Met in December" } }] });
  expect((await listHandler(store, "sam")).body).toEqual({ clients: [] });
  expect((await removeHandler(store, "sam", { id: client.id })).status).toBe(404);
  expect((await removeHandler(store, "pat", { id: client.id })).status).toBe(200);
});

test("an enquiry needs a name, and money cannot be negative", async () => {
  const store = memoryStore();
  expect((await saveHandler(store, "pat", newClient(null, " "))).status).toBe(400);
  const client = newClient(null, "Gus & Hal");
  client.content.commission = -1;
  expect((await saveHandler(store, "pat", client)).status).toBe(400);
});
