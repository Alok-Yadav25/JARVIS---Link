import { test, expect } from "@playwright/test";
for (const screen of ["all", "home", "voice", "chat"]) {
  test(`video reference ${screen}`, async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1350 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?showcase=1");
    await expect(
      page.getByText("Reference preview", { exact: true }),
    ).toBeVisible();
    if (screen !== "all")
      await page
        .getByRole("button", {
          name: screen.charAt(0).toUpperCase() + screen.slice(1),
          exact: true,
        })
        .click();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await expect(
      page.locator(`.reference-composition.reference-${screen}`),
    ).toBeVisible();
    await page.screenshot({ path: `docs/screenshots/redesign-${screen}.png` });
    if (screen === "voice")
      await expect(
        page.getByText("Aira is listening...", { exact: true }),
      ).toBeVisible();
    if (screen === "chat")
      await expect(
        page.getByText("Core agent parameters initialized.", { exact: true }),
      ).toBeVisible();
  });
}
test("live phone layout on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?app=1");
  await expect(
    page.getByRole("heading", { name: "What are we building today?" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await page.screenshot({ path: "docs/screenshots/redesign-mobile.png" });
});

test("reference animation stays separate from live commands", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/?showcase=1");
  await page.getByRole("button", { name: "Play video layout" }).click();
  await page.clock.runFor(4400);
  await expect(
    page.locator(".reference-composition.reference-voice"),
  ).toBeVisible();
  const entries = await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    return useStore.getState().entries.length;
  });
  expect(entries).toBe(0);
  await page
    .getByRole("button", { name: "Live assistant", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "What are we building today?" }),
  ).toBeVisible();
  await expect(
    page.getByText("Deployed AlphaRaptor.sh", { exact: false }),
  ).toHaveCount(0);
});

test("offline voice is honest and reduced motion pauses the orb", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?app=1");
  await page
    .getByRole("button", { name: "Start voice command", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Pair and connect a laptop" }),
  ).toBeVisible();
  await expect(page.locator(".aira-voice-status")).not.toContainText(
    "listening",
  );
  await expect
    .poll(() =>
      page
        .locator(".aira-orb video")
        .evaluate((el: HTMLVideoElement) => el.paused),
    )
    .toBe(true);
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Close chat", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "What are we building today?" }),
  ).toBeVisible();
});

test("live result bubbles remain accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?app=1");
  await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    link.stop();
    useStore.setState({
      entries: [
        {
          id: "accessibility-fixture",
          device: "test",
          time: 1,
          text: "System status",
          result: "Read-only test result.",
          steps: [],
        },
      ],
    });
  });
  await expect(page.getByRole("log", { name: "Conversation" })).toBeVisible();
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
});
