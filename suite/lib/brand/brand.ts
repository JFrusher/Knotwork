import { z } from "zod";

/** Under the table's size check, with room for the other fields. */
const LOGO_CHARS = 50_000;

/** Who a planner says they are, on their weddings. */
export const brandSchema = z.object({
  name: z.string().trim().min(1).max(100),
  contact: z.string().trim().max(100),
  website: z.string().trim().max(200),
  colour: z.string().regex(/^#[0-9a-f]{6}$/),
  logo: z.union([z.literal(""), z.string().max(LOGO_CHARS).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/)]),
});

export type Brand = z.infer<typeof brandSchema>;

export const NEW_BRAND: Brand = { name: "", contact: "", website: "", colour: "#d4af37", logo: "" };

/** The brand of this wedding's planner, or with no wedding, the signed-in person's own; and who asked. */
export async function readBrand(weddingId?: string): Promise<{ brand: Brand | null; account: string }> {
  const response = await fetch(`/api/planner/brand${weddingId ? `?wedding=${encodeURIComponent(weddingId)}` : ""}`);
  if (!response.ok) throw new Error("The planner's details could not be read.");
  const { brand, account } = (await response.json()) as { brand: unknown; account: string };
  return { brand: brand === null ? null : brandSchema.parse(brand), account };
}

export const fetchBrand = async (weddingId?: string): Promise<Brand | null> => (await readBrand(weddingId)).brand;

const LOGO_EDGE = 240;

/** A chosen picture, drawn small enough to travel with every call sheet. */
export async function logoFrom(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture could not be opened. Try a JPEG or a PNG.");
  });
  const scale = Math.min(1, LOGO_EDGE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const logo = canvas.toDataURL("image/png");
  if (logo.length > LOGO_CHARS) throw new Error("That logo is too detailed to send with a call sheet. Try a simpler one.");
  return logo;
}
