import { test, expect } from "@playwright/test";
import { renameSync } from "node:fs";
test("record redesigned reference animation", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
    recordVideo: { dir: "docs/demo", size: { width: 1440, height: 1080 } },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const recording = page.video()!;
  await page.goto("http://127.0.0.1:5174/?showcase=1");
  await expect(
    page.getByText("Reference preview", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play video layout" }).click();
  // One full source-length sequence; the original clip lasts approximately 10.28 seconds.
  await page.waitForTimeout(10600);
  expect(errors).toEqual([]);
  await context.close();
  renameSync(await recording.path(), "docs/demo/redesigned-reference.webm");
});
