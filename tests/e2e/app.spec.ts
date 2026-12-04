import { navigate } from "./navigation";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  QRCodeReader,
  RGBLuminanceSource,
  HybridBinarizer,
  BinaryBitmap,
} from "@zxing/library";

test("real QR scan pairing, encrypted command, approval denied, panic and revocation", async ({
  page,
}) => {
  const data = JSON.parse(readFileSync("test-results/stack.json", "utf8"));
  const luminance = new RGBLuminanceSource(
    Uint8ClampedArray.from(Buffer.from(data.qr_luminance, "base64")),
    data.qr_width,
    data.qr_height,
  );
  const decoded = new QRCodeReader()
    .decode(new BinaryBitmap(new HybridBinarizer(luminance)))
    .getText();
  expect(decoded).toBe(data.pairing_url);
  await page.goto(decoded);
  await expect(page).toHaveURL(/\?app=1$/);
  await expect(page.getByLabel("Pairing code")).toHaveValue(data.code);
  await expect(
    page.getByText("Ready to pair from your QR", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Connect laptop", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Do the numbers match?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "They match", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Meet your laptop." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Let’s get started" }).click();
  await expect(page.locator(".connection-stats")).toContainText("Connected");
  await page.getByLabel("Type a command").fill("system status");
  await page.getByLabel("Send command").click();
  await expect(page.locator(".latest-result")).toContainText("OS:");
  await expect(page.locator(".latest-result")).toContainText("0 Groq calls");
  await navigate(page, "Laptop workspace");
  await page
    .getByRole("button", { name: "Browse folder", exact: true })
    .click();
  await expect(page.locator(".workspace-file-list")).toContainText(
    "welcome.txt",
  );
  await page
    .getByRole("button", { name: "Read welcome.txt", exact: true })
    .click();
  await expect(page.locator(".exact-action")).toContainText("read text");
  await page.getByLabel("Slide to approve").fill("100");
  await page.getByLabel("Slide to approve").press("End");
  await expect(page.locator(".workspace-result")).toContainText(
    "A disposable test document.",
  );
  const direct = await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    return useStore.getState().entries[0].metrics;
  });
  expect(direct.groq_calls).toBe(0);
  expect(direct.path).toBe("direct");
  await navigate(page, "Settings");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByLabel("Email or username", { exact: true })
    .fill("paired_" + Date.now());
  await page
    .getByLabel("Password", { exact: true })
    .fill("a paired test password 42");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("a paired test password 42");
  await page.getByRole("button", { name: "Create my account" }).click();
  await page
    .getByLabel("Groq API key")
    .fill("gsk_test_paired_1234567890123456");
  await page.getByRole("button", { name: "Validate & save key" }).click();
  await expect(
    page.getByText("Groq key validated and saved", { exact: true }),
  ).toBeVisible();
  await navigate(page, "Laptop workspace");
  await page
    .getByRole("button", { name: "Configure laptop AI", exact: true })
    .click();
  await expect(
    page.getByText(
      "Your laptop confirmed AI setup. You can use its AI features now.",
      { exact: true },
    ),
  ).toBeVisible();
  await navigate(page, "Laptop controls");
  await page.getByLabel("Type a command").fill("shutdown");
  await page.getByLabel("Send command").click();
  await expect(
    page.getByRole("heading", { name: "You’re in control." }),
  ).toBeVisible();
  await expect(page.locator(".exact-action")).toContainText("shutdown");
  await page.getByRole("button", { name: "Deny action" }).click();
  await expect(page.locator(".latest-result")).toContainText("Action denied");
  await page.getByRole("button", { name: "Emergency stop" }).click();
  await page
    .getByRole("button", { name: "Stop execution", exact: true })
    .click();
  await expect(page.locator(".orb-state")).toContainText("EXECUTION PAUSED");
  await navigate(page, "Devices");
  await page.getByLabel("Revoke Integration Laptop").click();
  await page
    .getByRole("button", { name: "Revoke access", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your laptop is next." }),
  ).toBeVisible();
});

test("mobile layout, settings, and offline commands stay honest", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?app=1");
  await expect(
    page.getByRole("heading", { name: "What are we building today?" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  expect(overflow).toBeFalsy();
  await expect(page.locator("main>div")).toHaveCSS("opacity", "1");
  await page.screenshot({ path: testInfo.outputPath("mobile-home.png") });
  await page
    .getByRole("button", { name: "Summarize a document", exact: true })
    .click();
  await expect(page.getByLabel("Type a command")).toHaveValue(
    "Help me summarize a document from my allowed folders. Ask me which file to use.",
  );
  await page.getByLabel("Send command").click();
  await expect(
    page.getByRole("status").filter({ hasText: "Pair and connect a laptop" }),
  ).toBeVisible();
  await navigate(page, "Settings");
  await page.getByLabel("Recognition language").selectOption("hi-IN");
  await expect(page.getByLabel("Recognition language")).toHaveValue("hi-IN");
  await page.getByRole("button", { name: "Daylight" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page
    .getByLabel("Dismiss notification")
    .click()
    .catch(() => {});
  await expect(page.locator("main>div")).toHaveCSS("opacity", "1");
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath("mobile-settings.png") });
});

test("desktop screenshot and navigation", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/?app=1");
  await navigate(page, "Settings");
  await page.getByLabel("Relay WebSocket URL").fill("ws://127.0.0.1:8001/ws");
  await page.getByRole("button", { name: "Save & reconnect" }).click();
  await navigate(page, "Laptop controls");
  await navigate(page, "Devices");
  await expect(
    page.getByRole("heading", { name: "Devices", exact: true }),
  ).toBeVisible();
  await navigate(page, "Laptop controls");
  await page
    .getByLabel("Dismiss notification")
    .click()
    .catch(() => {});
  await expect(page.locator(".phone-display")).toBeVisible();
  await expect(page.locator("main>div")).toHaveCSS("opacity", "1");
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("mission-control.png"),
    fullPage: true,
  });
  await navigate(page, "History");
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
});

test("accessible home controls meet WCAG A/AA checks", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?app=1");
  await expect(page.locator("main>div")).toHaveCSS("opacity", "1");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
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
