import { test, expect } from "@playwright/test";

test("password-manager autofill is submitted even when input events were not dispatched", async ({
  page,
}) => {
  await page.goto("/?app=1&page=account");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const email = `autofill_${Date.now()}@example.com`;
  await page.evaluate((email) => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    set.call(document.querySelector("#cloud-username"), email);
    set.call(document.querySelector("#cloud-password"), "AutofillReady!2026");
    set.call(
      document.querySelector("#cloud-confirm-password"),
      "AutofillReady!2026",
    );
  }, email);
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator(".cloud-identity")).toContainText(email);
});

test("malformed JSON from account API produces a clear retry message", async ({
  page,
}) => {
  await page.route("**/api/account", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{broken",
    }),
  );
  await page.goto("/?app=1&page=account");
  await expect(page.locator(".cloud-notice")).toContainText("invalid response");
  await expect(
    page.getByRole("button", { name: "Retry connection" }),
  ).toBeEnabled();
});

test("microphone startup failure stays inside the UI instead of throwing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?app=1&page=cloud");
  await page.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        throw new DOMException("blocked", "NotAllowedError");
      }
      stop() {}
      abort() {}
    };
  });
  await page
    .getByRole("button", { name: "Dictate cloud message", exact: true })
    .click();
  await expect(page.locator(".toast")).toContainText(
    "Microphone could not start",
  );
  expect(errors).toEqual([]);
  await expect(
    page.getByRole("button", { name: "Dictate cloud message", exact: true }),
  ).toBeVisible();
});

test("laptop console preserves spaces and accepts quoted file paths", async ({
  page,
}) => {
  await page.goto("/?app=1&page=workspace");
  const actions = await page.evaluate(async () => {
    const { consoleAction } = await import(
      /* @vite-ignore */ "/src/lib/laptop.ts"
    );
    return [
      consoleAction('list "/Users/Alok/My  Notes"'),
      consoleAction("read C:\\Users\\Alok\\My  Notes\\draft.txt"),
    ];
  });
  expect(actions[0]).toEqual({
    name: "list_folder",
    arguments: { path: "/Users/Alok/My  Notes" },
  });
  expect(actions[1]).toEqual({
    name: "read_text",
    arguments: { path: "C:\\Users\\Alok\\My  Notes\\draft.txt" },
  });
});

test("temporary account refresh failure keeps the session and shows a retry notice", async ({
  page,
}) => {
  const user = {
    id: "retained-session",
    username: "member@example.com",
    configured: false,
    model: "openai/gpt-oss-120b",
  };
  let offline = false;
  await page.route("**/api/account", (r) =>
    r.fulfill(
      offline
        ? {
            status: 503,
            json: { detail: "Temporarily unavailable. Retry shortly." },
          }
        : { json: { user } },
    ),
  );
  await page.route("**/api/ai/connections", (r) =>
    r.fulfill({ json: { connections: [] } }),
  );
  await page.goto("/?app=1&page=account");
  await expect(page.locator(".cloud-identity")).toContainText(user.username);
  offline = true;
  await page.evaluate(async () => {
    const { refreshCloud } = await import(
      /* @vite-ignore */ "/src/lib/cloud.ts"
    );
    await refreshCloud();
  });
  await expect(page.locator(".cloud-identity")).toContainText(user.username);
  await expect(page.locator(".cloud-notice")).toContainText(
    "Temporarily unavailable",
  );
  offline = false;
  await page.getByRole("button", { name: "Retry connection" }).click();
  await expect(page.locator(".cloud-notice")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Alok Yadav on GitHub" }).locator("svg"),
  ).toHaveCount(1);
});
