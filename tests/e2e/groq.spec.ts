import { test, expect } from "@playwright/test";
import { navigate } from "./navigation";
test("Groq setup is truthful offline and task ideas only prefill a draft", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await navigate(page, "Settings");
  await expect(
    page.getByText("Connect a laptop to check Groq", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refresh Groq status" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("heading", { name: "AI connection", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Groq API key")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Daily productivity", exact: false })
    .click();
  await expect(page.getByLabel("Type a command")).toHaveValue(/plan my day/);
  const count = await page.evaluate(async () => {
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    return useStore.getState().entries.length;
  });
  expect(count).toBe(0);
});

test("paired provider status exposes configuration without credentials", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await page.evaluate(async () => {
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    useStore.setState({ page: "settings" });
    await link.dispatch(
      {
        type: "settings.result",
        groq: {
          configured: true,
          models: { planner: "openai/gpt-oss-120b" },
          tool_count: 40,
          max_steps: 6,
          max_completion_tokens: 3072,
        },
      },
      "fixture",
    );
    useStore.setState({ online: true });
  });
  await expect(
    page.getByText("Key configured on your laptop", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".provider-models")).toContainText("40");
  await expect(page.getByLabel("Groq API key")).toHaveCount(0);
});
