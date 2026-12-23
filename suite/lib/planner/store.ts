import type { Client } from "./clients";

/** A planner's client records, behind an interface as the other stores are. */
export interface ClientStore {
  list(owner: string): Promise<Client[]>;
  /** Adds the record, or replaces the one with its id. */
  save(owner: string, client: Client): Promise<void>;
  /** False when the owner had no such record. */
  remove(owner: string, id: string): Promise<boolean>;
}

export function memoryStore(): ClientStore {
  const rows = new Map<string, Client & { owner: string }>();
  return {
    async list(owner) {
      return [...rows.values()].filter((row) => row.owner === owner).map(({ id, weddingId, content }) => ({ id, weddingId, content }));
    },
    async save(owner, client) {
      rows.set(client.id, { ...client, owner });
    },
    async remove(owner, id) {
      return rows.get(id)?.owner === owner && rows.delete(id);
    },
  };
}
