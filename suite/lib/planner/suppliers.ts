import { z } from "zod";

/** A supplier as a planner keeps one between weddings: how to reach them, nothing about a wedding. */
export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(100),
  tag: z.string().max(100).nullable(),
  phone: z.string().max(100),
  email: z.string().max(200),
});

export type Supplier = z.infer<typeof supplierSchema>;

/** What only the book knows: none of it goes onto a wedding. */
export const supplierRecordSchema = z.object({ rating: z.number().int().min(0).max(5), notes: z.string().max(2000) });

export type KeptSupplier = Supplier & z.infer<typeof supplierRecordSchema> & { id: string };

export const stars = (rating: number) => "★".repeat(rating) + "☆".repeat(5 - rating);

export interface AddressBook {
  suppliers: KeptSupplier[];
  /** Whose book it is, sent back with a change in case another tab has switched account. */
  account: string;
}

async function call(method: string, body?: unknown): Promise<Response> {
  const response = await fetch("/api/planner/suppliers", {
    method,
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Your address book could not be reached.");
  return response;
}

export const readBook = async (): Promise<AddressBook> => (await (await call("GET")).json()) as AddressBook;

export const saveSuppliers = async (account: string, suppliers: Supplier[]): Promise<void> => void (await call("POST", { account, suppliers }));

export const saveRecord = async (account: string, name: string, record: z.infer<typeof supplierRecordSchema>): Promise<void> => void (await call("PUT", { account, name, ...record }));

export const forgetSupplier = async (account: string, name: string): Promise<void> => void (await call("DELETE", { account, name }));
