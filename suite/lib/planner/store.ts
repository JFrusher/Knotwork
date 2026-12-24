import type { Client } from "./clients";

/** A planner's client records, behind an interface as the other stores are. */
export interface ClientStore {
  list(owner: string): Promise<Client[]>;
  /**
   * Adds a version 0 record, or replaces the one still at this version. Null
   * when it changed or went since it was read.
   */
  save(owner: string, client: Client): Promise<Client | null>;
  /** False when the owner has no such record at this version. */
  remove(owner: string, id: string, version: number): Promise<boolean>;
}

export function memoryStore(): ClientStore {
  const rows = new Map<string, Client & { owner: string }>();
  return {
    async list(owner) {
      return [...rows.values()].filter((row) => row.owner === owner).map(({ id, weddingId, version, content }) => ({ id, weddingId, version, content }));
    },
    async save(owner, client) {
      if ((rows.get(client.id)?.version ?? 0) !== client.version) return null;
      const saved = { ...client, version: client.version + 1 };
      rows.set(client.id, { ...saved, owner });
      return saved;
    },
    async remove(owner, id, version) {
      const row = rows.get(id);
      return row?.owner === owner && row.version === version && rows.delete(id);
    },
  };
}
