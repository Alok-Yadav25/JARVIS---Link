import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { navigate } from "./navigation";
const key = "gsk_test_browser_1234567890123456";

test("website account, saved key, cloud research, history and sign-out work without a laptop", async ({
  page,
  context,
}) => {
  await page.goto("/?app=1&page=settings");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByLabel("Email or username", { exact: true })
    .fill("cloud_" + Date.now());
  await page
    .getByLabel("Password", { exact: true })
    .fill("a browser test password 42");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a browser test password 42");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByLabel("Groq API key")).toBeVisible();
  await page.getByLabel("Groq API key").fill(key);
  await page.getByRole("button", { name: "Validate & save key" }).click();
  await expect(
    page.getByText("Groq key validated and saved", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Groq API key")).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Connect laptop AI", exact: true }),
  ).toBeDisabled();
  expect(
    (await context.cookies()).find((c) => c.name === "jarvis_session")
      ?.httpOnly,
  ).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "jarvis_session",
  );
  await navigate(page, "Cloud assistant");
  await page
    .getByRole("button", { name: "Research a topic", exact: true })
    .click();
  await expect(page.getByLabel("Cloud task type")).toHaveValue("research");
  await page
    .getByLabel("Message cloud assistant")
    .fill("Compare browser standards with source links");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".cloud-answer")).toContainText(
    "Mocked cloud response",
  );
  await expect(page.locator(".cloud-answer a")).toHaveAttribute(
    "href",
    "https://example.com/research",
  );
  await navigate(page, "History");
  await page.getByRole("button", { name: "Cloud chat", exact: true }).click();
  await expect(page.locator(".history-list")).toContainText(
    "Compare browser standards",
  );
  const browserData = await page.evaluate(async () => {
    const { get } = await import(
      /* @vite-ignore */ "/node_modules/.vite/deps/idb-keyval.js"
    );
    return JSON.stringify({
      prefs: await get("prefs-v1"),
      devices: await get("devices-v1"),
      local: { ...localStorage },
      session: { ...sessionStorage },
    });
  });
  expect(browserData).not.toContain(key);
  await page.reload();
  await navigate(page, "Settings");
  await expect(
    page.getByText("Groq key validated and saved", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out of cloud" }).click();
  await expect(
    page.getByRole("button", { name: "Sign in to cloud" }),
  ).toBeVisible();
  await navigate(page, "Cloud assistant");
  await expect(
    page.getByText("Make it yours in a minute.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".cloud-turn")).toHaveCount(0);
});

for (const theme of ["dark", "light"])
  for (const width of [390, 1440]) {
    test(`cloud onboarding is accessible and responsive ${theme} ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/?app=1&page=cloud");
      await page.evaluate(async (theme) => {
        const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
        useStore.getState().savePrefs({ theme });
        await document.fonts.ready;
      }, theme);
      await expect(
        page.getByRole("heading", {
          name: "A little spark. A lot of possibility.",
        }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
      ).toBe(false);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.getByRole("button", { name: "Set up AI connection" }).click();
      await expect(
        page.getByRole("heading", { name: "AI connection", exact: true }),
      ).toBeVisible();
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
        await page.goto("/?app=1&page=cloud");
        await page.screenshot({
          path: `docs/screenshots/cloud-${width === 390 ? "phone" : "desktop"}.png`,
        });
      }
    });
  }
