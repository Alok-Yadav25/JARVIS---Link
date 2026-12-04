import type { Page } from "@playwright/test";
export async function navigate(page: Page, destination: string) {
  if (
    await page
      .getByRole("button", { name: "Close chat", exact: true })
      .isVisible()
  )
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Navigation" })
    .getByRole("button", { name: destination, exact: true })
    .click();
}
