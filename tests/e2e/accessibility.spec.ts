import { navigate } from "./navigation";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const theme of ["dark", "light"]) {
  for (const view of [
    "home",
    "devices",
    "history",
    "settings",
    "pairing",
    "approval",
  ]) {
    test(`${view} accessibility in ${theme} theme`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/?app=1");
      await page.evaluate(
        async ({ theme, view }) => {
          const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
          const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
          link.stop();
          useStore.setState({
            page: ["pairing", "approval"].includes(view) ? "home" : view,
          });
          useStore.getState().savePrefs({ theme });
          if (view === "approval")
            useStore.setState({
              active: "test",
              approval: {
                task_id: "test",
                approval_id: "test",
                reason: "Approve a test action.",
                expires_in: 60,
                action: { tool: "screenshot", risk: 2, arguments: {} },
              },
            });
        },
        { theme, view },
      );
      if (view === "pairing") await navigate(page, "Pair a device");
      await expect(page.locator("main>div")).toHaveCSS("opacity", "1");
      if (view === "settings")
        await expect(page.getByLabel("Recognition language")).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      let builder = new AxeBuilder({ page }).withTags([
        "wcag2a",
        "wcag2aa",
        "wcag21aa",
      ]);
      if (view === "pairing" || view === "approval")
        builder = builder.include("[role=dialog]");
      const result = await builder.analyze();
      if (result.violations.length)
        await testInfo.attach("accessibility-details", {
          body: JSON.stringify(result.violations, null, 2),
          contentType: "application/json",
        });
      expect(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      ).toEqual([]);
    });
  }
}
