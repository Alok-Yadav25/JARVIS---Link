import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { navigate } from "./navigation";

for (const theme of ["dark", "light"]) {
  for (const viewport of [
    { name: "desktop", width: 1440, height: 1000 },
    { name: "phone", width: 390, height: 844 },
  ]) {
    test(`deployed use guide in ${theme} theme on ${viewport.name}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/?app=1&page=help");
      await expect(
        page.getByRole("heading", {
          name: "How to use JARVIS Link",
          exact: true,
        }),
      ).toBeVisible();
      await page.evaluate(async (theme) => {
        const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
        useStore.getState().savePrefs({ theme });
        await document.fonts.ready;
        const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
        link.stop();
        useStore.setState({ toast: "" });
      }, theme);
      const text = await page.locator(".help-page").innerText();
      expect(text).not.toMatch(
        /localhost|127\.0\.0\.1|\bnpm\b|pip install|scripts\/dev|cloudflared|uvicorn|\bvite\b|\btunnel\b/i,
      );
      expect(text).toContain("Deployed website guide");
      expect(text).toContain("jarvis pair");
      expect(text).toContain("MATCH");
      expect(text).toContain("Validate & save key");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
      ).toBe(false);
      const scan = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        scan.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      ).toEqual([]);
      if (theme === "dark") {
        await page
          .getByRole("heading", { name: "How to use JARVIS Link", exact: true })
          .click();
        await page.screenshot({
          path: testInfo.outputPath(`help-${viewport.name}.png`),
        });
      }
    });
  }
}

test("help is reachable from the published-site navigation and assistant menu", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await expect(page).toHaveURL(/\?app=1&page=help$/);
  await expect(
    page.getByRole("heading", { name: "How to use JARVIS Link" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open assistant", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "A little spark. A lot of possibility.",
    }),
  ).toBeVisible();
  await navigate(page, "Help");
  await page.getByLabel("Search help answers").fill("microphone");
  await expect(page.locator(".help-faq-items details")).toHaveCount(1);
  await page
    .getByText("Why is my microphone not working?", { exact: true })
    .click();
  await expect(page.locator(".help-faq-items")).toContainText(
    "browser permissions",
  );
  await page.getByLabel("Clear help search").click();
  await expect(page.locator(".help-faq-items details")).toHaveCount(10);
  await page.getByRole("button", { name: "Open history", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
});

test("phone help navigation and guide pairing action work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "How to use JARVIS Link" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pair a device", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Bring your laptop closer." }),
  ).toBeVisible();
});

for (const width of [705, 768]) {
  test(`landing navigation still fits at ${width}px with Help`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const menu = page.getByRole("button", { name: "Open menu", exact: true });
    if (await menu.isVisible()) await menu.click();
    const button = page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Open assistant", exact: true });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  });
}
