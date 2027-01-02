import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/** A plain PNG of the size asked for, drawn by the browser. */
async function png(page: Parameters<typeof storedDocument>[0], width: number, height: number) {
  const url = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      canvas.getContext("2d")!.fillRect(0, 0, 20, 20);
      return canvas.toDataURL("image/png");
    },
    [width, height],
  );
  return { name: "art.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1]!, "base64") };
}

test("your own artwork goes behind the names, and a second one replaces it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/stationery");
  const open = async () => {
    await page.getByRole("button", { name: "Designs", exact: true }).click();
    await page.getByRole("button", { name: "From Canva" }).click();
  };
  const dialog = page.getByRole("dialog", { name: "Designs" });
  const artwork = async () =>
    ((await storedDocument(page)).stationery.pieces[0].template.elements as { id: string; imageId?: string; z: number; w: number }[]);

  await open();
  await expect(dialog.getByText("1004 × 650 px")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);

  await dialog.locator("input[type=file]").setInputFiles(await png(page, 500, 500));
  await expect(dialog.getByRole("alert")).toContainText("not the shape of this card");

  await dialog.locator("input[type=file]").setInputFiles(await png(page, 1004, 650));
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await artwork()).filter((el) => el.id === "artwork").length).toBe(1);
  const first = (await artwork()).find((el) => el.id === "artwork")!;
  expect(first.w).toBe(85);
  expect(first.z).toBe(Math.min(...(await artwork()).map((el) => el.z)));

  await open();
  await dialog.locator("input[type=file]").setInputFiles(await png(page, 2008, 1300));
  await expect.poll(async () => (await artwork()).find((el) => el.id === "artwork")!.imageId).not.toBe(first.imageId);
  expect((await artwork()).filter((el) => el.id === "artwork")).toHaveLength(1);
});
