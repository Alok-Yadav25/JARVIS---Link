import { test, expect } from "@playwright/test";
import { navigate } from "./navigation";

const sizes = [
  { name: "small-phone", width: 320, height: 568 },
  { name: "phone", width: 390, height: 844 },
  { name: "small-landscape-phone", width: 568, height: 320 },
  { name: "landscape-phone", width: 844, height: 390 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "small-laptop", width: 1024, height: 600 },
  { name: "laptop", width: 1366, height: 768 },
  { name: "desktop", width: 1920, height: 1080 },
];
for (const size of sizes) {
  test(`same visual effects and usable controls on ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?app=1");
    await expect(
      page.getByRole("heading", { name: "What are we building today?" }),
    ).toBeVisible();
    const home = await page.evaluate(() => {
      const rect = (selector: string) => {
        const r = document.querySelector(selector)!.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      return {
        viewport: { width: innerWidth, height: innerHeight },
        display: rect(".live-canvas .phone-display"),
        intro: rect(".aira-home-intro"),
        cards: rect(".aira-suggestions"),
        composer: rect(".aira-home-composer"),
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(home.overflow).toBe(false);
    expect(home.display.width).toBe(size.width);
    expect(home.display.height).toBe(size.height);
    const overlaps = (a: typeof home.cards, b: typeof home.composer) =>
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top;
    expect(overlaps(home.cards, home.composer)).toBe(false);
    expect(overlaps(home.intro, home.composer)).toBe(false);
    for (const section of [home.intro, home.cards, home.composer])
      expect(
        Math.abs((section.left + section.right) / 2 - size.width / 2),
      ).toBeLessThan(1);
    expect(home.intro.bottom).toBeLessThanOrEqual(home.composer.top);
    expect(home.composer.bottom).toBeLessThanOrEqual(home.cards.top);
    await page
      .getByLabel("Type a command")
      .fill("Keep this draft while resizing");
    await expect(page.getByLabel("Send command")).toBeInViewport();
    await page.getByLabel("Type a command").fill("");
    await page.evaluate(async () => {
      const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
      const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
      link.stop();
      useStore.setState({ toast: "" });
    });
    await page
      .getByRole("heading", { name: "What are we building today?" })
      .click();
    if (["phone", "tablet", "laptop", "desktop"].includes(size.name))
      await page.screenshot({
        path: `docs/screenshots/responsive-${size.name}.png`,
      });
    await page
      .getByRole("button", { name: "Start voice command", exact: true })
      .click();
    await expect(page.locator(".aira-orb video")).toBeVisible();
    const voice = await page.evaluate(() => {
      const text = document
        .querySelector(".aira-transcript")!
        .getBoundingClientRect();
      const controls = document
        .querySelector(".aira-voice-controls")!
        .getBoundingClientRect();
      return {
        bottom: text.bottom,
        controlsTop: controls.top,
        controlsBottom: controls.bottom,
      };
    });
    expect(voice.bottom).toBeLessThanOrEqual(voice.controlsTop);
    expect(voice.controlsBottom).toBeLessThanOrEqual(size.height);
    await expect(page.getByLabel("Start voice command")).toBeInViewport();
    if (size.name === "desktop")
      await page.screenshot({
        path: "docs/screenshots/responsive-desktop-voice.png",
      });
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "What are we building today?" }),
    ).toBeVisible();
    await navigate(page, "Settings");
    await expect(page.getByLabel("Recognition language")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    await page.getByRole("button", { name: "Back to assistant" }).click();
    await expect(
      page.getByRole("heading", { name: "What are we building today?" }),
    ).toBeVisible();
    await page.evaluate(async () => {
      const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
      useStore.setState({
        entries: [
          {
            id: "responsive-fixture",
            device: "test",
            time: 1,
            text: "System status",
            result: "Read-only layout test result.",
            steps: [],
          },
        ],
      });
    });
    await expect(page.getByRole("log", { name: "Conversation" })).toBeVisible();
    await expect(page.getByLabel("Type a command")).toBeInViewport();
    if (size.name === "desktop")
      await page.screenshot({
        path: "docs/screenshots/responsive-desktop-chat.png",
      });
  });
}

test("resizing preserves the command draft and animation state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?app=1");
  await page.getByLabel("Type a command").fill("System status");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByLabel("Type a command")).toHaveValue("System status");
  await page.getByLabel("Type a command").fill("");
  await page.getByLabel("Start voice command").click();
  const video = page.locator(".aira-orb video");
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(0.1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(video).toBeVisible();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.paused))
    .toBe(false);
});
