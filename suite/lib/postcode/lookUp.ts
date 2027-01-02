import { z } from "zod";

const answered = z.union([z.object({ latitude: z.number(), longitude: z.number() }), z.object({ error: z.string() })]);

/** A UK postcode's position, or why there is none. Here, not in the tool: tools make no requests (`apps/offline.test.ts`). */
export async function lookUpPostcode(postcode: string): Promise<z.infer<typeof answered>> {
  try {
    const response = await fetch("/api/postcode", { method: "POST", body: JSON.stringify({ postcode }) });
    return answered.parse(await response.json());
  } catch {
    return { error: "The postcode could not be looked up. Check your connection and try again." };
  }
}
