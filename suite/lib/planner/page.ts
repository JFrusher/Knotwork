import { z } from "zod";

export const slugSchema = z.string().regex(/^[a-z0-9-]{3,40}$/, "Use 3 to 40 small letters, numbers or dashes for the address.");

/** What a planner says about themselves; their name, logo and contact come from their brand. */
export const pageSchema = z.object({
  about: z.string().max(2000),
  offers: z.array(z.object({ title: z.string().trim().min(1).max(100), price: z.string().trim().max(50) })).max(8),
  reviews: z.array(z.object({ quote: z.string().trim().min(1).max(500), who: z.string().trim().max(100) })).max(8),
});

export type Page = z.infer<typeof pageSchema>;

export const NEW_PAGE: Page = { about: "", offers: [], reviews: [] };

export const photoSchema = z.object({
  image: z.string().max(500_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
  alt: z.string().trim().min(1, "Say what the photo shows.").max(200),
});

export const enquirySchema = z.object({
  names: z.string().trim().min(1, "Say who you are.").max(200),
  date: z.union([z.literal(""), z.iso.date()]),
  venue: z.string().trim().max(200),
  contact: z.string().trim().min(1, "Leave an email or a phone number.").max(200),
  message: z.string().trim().max(2000),
});

export type Enquiry = z.infer<typeof enquirySchema>;

const PHOTO_EDGE = 1200;

/** A chosen picture, drawn small enough to sit on the page. */
export async function photoFrom(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture could not be opened. Try a JPEG or a PNG.");
  });
  const scale = Math.min(1, PHOTO_EDGE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}
