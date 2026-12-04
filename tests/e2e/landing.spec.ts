import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const size of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "phone", width: 390, height: 844 },
]) {
  test(`dynamic landing on ${size.name}`, async ({ page }, testInfo) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Less clicking. More possibility." }),
    ).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    await expect(page.locator(".hero-core video")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`landing-${size.name}.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Research", exact: true }).click();
    await expect(page.locator(".hero-command-text")).toContainText(
      "Research this idea",
    );
    await page.getByRole("tab", { name: "Phone", exact: true }).click();
    await expect(page.getByRole("tabpanel")).toContainText(
      "Scan on your phone",
    );
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      scan.violations.map((item) => ({
        id: item.id,
        nodes: item.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    ).toEqual([]);
    await page
      .getByRole("button", { name: "Try this idea", exact: true })
      .click();
    await expect(page.getByLabel("Message cloud assistant")).toHaveValue(
      /Research a topic/,
    );
    const count = await page.evaluate(async () => {
      const { useCloud } = await import(/* @vite-ignore */ "/src/lib/cloud.ts");
      return useCloud.getState().entries.length;
    });
    expect(count).toBe(0);
  });
}

test("landing history navigation, real filters and export", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "View your history", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main>div")).toHaveCSS("filter", "blur(0px)");
  await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    link.stop();
    useStore.setState({
      entries: [
        {
          id: "done",
          text: "Find project notes",
          time: Date.now(),
          steps: [],
          ok: true,
          result: "Found your notes.",
        },
        {
          id: "stopped",
          text: "Shutdown",
          time: Date.now(),
          steps: [],
          ok: false,
          result: "Action denied.",
        },
      ],
    });
  });
  await expect(page.locator(".history-entry")).toHaveCount(2);
  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(page.locator(".history-entry")).toHaveCount(1);
  await page.getByRole("button", { name: /Find project notes/ }).click();
  await expect(
    page.getByText("Found your notes.", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export history", exact: true })
    .click();
  expect((await download).suggestedFilename()).toMatch(/^jarvis-session-/);
  await page.locator(".aira-utility").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    useStore.setState({ toast: "" });
  });
  await page.getByRole("heading", { name: "History", exact: true }).click();
  await page.screenshot({
    path: testInfo.outputPath("history-page.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Laptop audit", exact: true }).click();
  await expect(
    page.getByText("Your laptop holds the full story.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refresh laptop audit" }),
  ).toBeDisabled();
});

test("expired QR is scrubbed, refused and never connects its relay", async ({
  page,
}) => {
  const payload = {
    v: 2,
    code: "ABC234",
    relay: "wss://never-contact.example/ws",
    laptop: "lp_abcdefghjk",
    expires_at: Math.floor(Date.now() / 1000) - 1,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sockets: string[] = [];
  page.on("websocket", (socket) => sockets.push(socket.url()));
  await page.goto("/#pair=" + encoded);
  await expect(page.getByRole("alert")).toContainText("expired");
  await expect(page).toHaveURL(/\?app=1$/);
  expect(sockets.some((url) => url.includes("never-contact"))).toBe(false);
  await expect(page.getByLabel("Pairing code")).toHaveValue("");
});

test("QR pins the expected laptop and rejects substitution", async ({
  page,
}) => {
  await page.goto("/?app=1");
  const refused = await page.evaluate(async () => {
    const { Link, link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    const { Identity, deviceId } = await import(
      /* @vite-ignore */ "/src/lib/crypto.ts"
    );
    link.stop();
    const peer = await Identity.load();
    const connection = new Link();
    useStore.setState({
      pair: {
        code: "ABC234",
        stage: "searching",
        expectedPeer: "lp_abcdefghjk",
      },
    });
    try {
      await connection.receive({
        type: "pair.peer",
        code: "ABC234",
        peer: await deviceId(peer.pub, false),
        pub: peer.pub,
        name: "Substitute",
      });
      return false;
    } catch {
      return true;
    }
  });
  expect(refused).toBe(true);
});

test("hero rotates ideas, responds to the pointer and respects reduced motion", async ({
  page,
}) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.clock.runFor(800);
  await expect(page.locator(".hero-core .aira-orb")).toHaveCSS(
    "animation-name",
    "landing-float",
  );
  await expect
    .poll(() =>
      page
        .locator(".hero-core video")
        .evaluate((video: HTMLVideoElement) => video.currentTime),
    )
    .toBeGreaterThan(0.1);
  await page.clock.runFor(5100);
  await expect(page.locator(".hero-command-text")).toContainText(
    "Research this idea",
  );
  const visual = page.locator(".hero-visual");
  const box = await visual.boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.75, box!.y + box!.height * 0.4);
  const offset = await visual.evaluate((el) =>
    el.style.getPropertyValue("--pointer-x"),
  );
  expect(parseFloat(offset)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".hero-core .aira-orb")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect
    .poll(() =>
      page
        .locator(".hero-core video")
        .evaluate((video: HTMLVideoElement) => video.paused),
    )
    .toBe(true);
});

test("live history keeps its filter when a pending task completes", async ({
  page,
}) => {
  await page.goto("/?app=1&page=history");
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main>div")).toHaveCSS("filter", "blur(0px)");
  await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    link.stop();
    useStore.setState({
      entries: [
        {
          id: "live-history",
          text: "Read a document",
          time: Date.now(),
          steps: [],
        },
      ],
    });
  });
  await page.getByRole("button", { name: "Pending", exact: true }).click();
  await expect(page.locator(".history-entry")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    useStore.setState({
      entries: [
        {
          ...useStore.getState().entries[0],
          result: "Document read.",
          ok: true,
        },
      ],
    });
  });
  await expect(
    page.getByRole("button", { name: "Pending", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".history-entry")).toHaveCount(0);
  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(page.locator(".history-entry")).toHaveCount(1);
});
