import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { navigate } from "./navigation";

test("email signup, useful validation, persistent session and sign-in work", async ({
  page,
}) => {
  await page.goto("/?app=1&page=account");
  const email = `phone_${Date.now()}@example.com`,
    password = "PhoneReady!2026";
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Email or username", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("DifferentPassword!2026");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator("#confirmation-error")).toContainText(
    "do not match",
  );
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator(".cloud-identity")).toContainText(email);
  await page.reload();
  await expect(page.locator(".cloud-identity")).toContainText(email);
  await page.getByRole("button", { name: "Sign out of cloud" }).click();
  await page
    .getByLabel("Email or username", { exact: true })
    .fill(email.toUpperCase());
  await page.getByLabel("Password", { exact: true }).fill("WrongPassword!2026");
  await page.getByRole("button", { name: "Sign in to cloud" }).click();
  await expect(page.locator(".cloud-error")).toContainText(
    "password is incorrect",
  );
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in to cloud" }).click();
  await expect(page.locator(".cloud-identity")).toContainText(email);
  await expect(
    page.getByRole("link", { name: "Alok Yadav", exact: true }),
  ).toHaveAttribute("href", "https://github.com/Alok-Yadav25");
});

test("localhost alias can create accounts without a cross-origin rejection", async ({
  page,
}) => {
  await page.goto("http://localhost:5174/?app=1&page=account");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const email = `alias_${Date.now()}@example.com`;
  await page.getByLabel("Email or username", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("AliasReady!2026");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("AliasReady!2026");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator(".cloud-identity")).toContainText(email);
});

test("signup errors explain email and password rules before making requests", async ({
  page,
}) => {
  let attempts = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/account/register")) attempts++;
  });
  await page.goto("/?app=1&page=account");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByLabel("Email or username", { exact: true })
    .fill("not an email");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.locator("#identity-error")).toContainText(
    "alok@example.com",
  );
  await expect(page.locator("#password-error")).toContainText("12–128");
  expect(attempts).toBe(0);
});

test("blocked cookies cannot produce a false signed-in state", async ({
  page,
}) => {
  await page.route("**/api/account", (r) =>
    r.fulfill({ json: { user: null } }),
  );
  await page.route("**/api/account/login", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "fixture",
          username: "fixture@example.com",
          configured: false,
        },
      },
    }),
  );
  await page.goto("/?app=1&page=account");
  await page
    .getByLabel("Email or username", { exact: true })
    .fill("fixture@example.com");
  await page.getByLabel("Password", { exact: true }).fill("CookieTest!2026");
  await page.getByRole("button", { name: "Sign in to cloud" }).click();
  await expect(page.locator(".cloud-error")).toContainText(
    "did not keep the sign-in cookie",
  );
  await expect(page.getByLabel("Groq API key")).toHaveCount(0);
});

test("a static HTML fallback explains the missing backend and does not freeze retries", async ({
  page,
}) => {
  await page.route("**/api/account", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Static shell</title>",
    }),
  );
  await page.goto("/?app=1&page=account");
  await expect(page.locator(".cloud-notice")).toContainText(
    "backend is not connected",
  );
  await expect(
    page.getByRole("button", { name: "Retry connection" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Sign in to cloud" }),
  ).toBeEnabled();
});

test("a stale account refresh cannot undo a successful sign-in", async ({
  page,
}) => {
  await page.goto("/?app=1&page=account");
  await expect(
    page.getByRole("button", { name: "Sign in to cloud" }),
  ).toBeVisible();
  const current = await page.evaluate(async () => {
    const { refreshCloud, authenticateCloud, useCloud } = await import(
      /* @vite-ignore */ "/src/lib/cloud.ts"
    );
    const original = window.fetch;
    let release: ((r: Response) => void) | undefined;
    let gets = 0;
    const user = {
      id: "signed-in-fixture",
      username: "fixture@example.com",
      configured: false,
      model: "openai/gpt-oss-120b",
    };
    const json = (data: unknown) =>
      new Response(JSON.stringify(data), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    window.fetch = async (input, options) => {
      if (String(input).endsWith("/account") && options?.method === "GET") {
        if (gets++ === 0)
          return new Promise<Response>((resolve) => {
            release = resolve;
          });
        return json({ user });
      }
      if (String(input).endsWith("/account/login")) return json({ user });
      return original(input, options);
    };
    const pending = refreshCloud();
    await authenticateCloud(
      "fixture@example.com",
      "FixturePassword!2026",
      false,
    );
    release!(json({ user: null }));
    await pending;
    window.fetch = original;
    return useCloud.getState().user?.id;
  });
  expect(current).toBe("signed-in-fixture");
});

test("manual phone pairing auto-connects and keeps connection settings optional", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await page.evaluate(async () => {
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    (window as any).__pairCalls = [];
    link.pairInvite = async (invite: any) => {
      (window as any).__pairCalls.push(invite);
    };
  });
  await navigate(page, "Pair a device");
  await expect(page.getByLabel("Relay WebSocket URL")).not.toBeVisible();
  await page.getByLabel("Pairing code").fill("K7R-4QM");
  await page
    .getByRole("button", { name: "Connect laptop", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__pairCalls.length))
    .toBe(1);
  expect(await page.evaluate(() => (window as any).__pairCalls[0].code)).toBe(
    "K7R4QM",
  );
});

test("pasted laptop invitation preserves the QR identity pin and expiry", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await navigate(page, "Pair a device");
  const invite = {
    v: 2,
    code: "K7R4QM",
    relay: "ws://127.0.0.1:8001/ws",
    laptop: "lp_abcdefghij",
    expires_at: Math.floor(Date.now() / 1000) + 115,
  };
  const url =
    "http://127.0.0.1:5174/#pair=" +
    Buffer.from(JSON.stringify(invite)).toString("base64url");
  await page.getByText("Have a pairing link instead?", { exact: true }).click();
  await page.getByLabel("Pairing link from laptop").fill(url);
  await page
    .getByRole("button", { name: "Use pairing link", exact: true })
    .click();
  await expect(page.getByLabel("Pairing code")).toHaveValue("K7R4QM");
  await expect(page.locator(".invite-details")).toContainText("lp_abcdefghij");
  await expect(page.locator(".invite-details")).toContainText("Expires in");
});

for (const theme of ["dark", "light"])
  for (const width of [390, 1440])
    test(`account onboarding is accessible ${theme} ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/?app=1&page=account");
      await page.evaluate(async (theme) => {
        const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
        useStore.getState().savePrefs({ theme });
        await document.fonts.ready;
      }, theme);
      await page
        .getByRole("button", { name: "Create account", exact: true })
        .click();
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
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
      ).toBe(false);
      await expect(
        page.getByRole("link", { name: "Alok Yadav on GitHub" }),
      ).toHaveAttribute("href", "https://github.com/Alok-Yadav25");
      if (theme === "dark")
        await page.screenshot({
          path: `docs/screenshots/account-${width === 390 ? "phone" : "desktop"}.png`,
          fullPage: true,
        });
    });
