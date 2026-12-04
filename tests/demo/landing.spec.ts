import { test, expect } from "@playwright/test";
import { renameSync } from "node:fs";
test("record the dynamic landing and navigation", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    recordVideo: { dir: "docs/demo", size: { width: 1440, height: 1000 } },
  });
  const page = await context.newPage(),
    video = page.video()!;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5174/");
  await expect(
    page.getByRole("heading", { name: "Less clicking. More possibility." }),
  ).toBeVisible();
  await page.waitForTimeout(1800);
  const box = await page.locator(".hero-visual").boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + box!.height * 0.3, {
    steps: 30,
  });
  await page.getByRole("button", { name: "Research", exact: true }).click();
  await page.waitForTimeout(1300);
  await page.getByRole("tab", { name: "Phone", exact: true }).click();
  await page.waitForTimeout(1600);
  await page.getByRole("tab", { name: "Connected", exact: true }).click();
  await page.waitForTimeout(1200);
  await page
    .getByRole("button", { name: "View your history", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(1300);
  expect(errors).toEqual([]);
  await context.close();
  renameSync(await video.path(), "docs/demo/landing-tour.webm");
});
