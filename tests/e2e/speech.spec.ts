import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mockSpeech(page: Page) {
  await page.addInitScript(() => {
    const mock: any = {
      calls: [],
      current: null,
      cancelled: 0,
      blocked: false,
    };
    (window as any).__tts = mock;
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        text: string;
        lang = "";
        rate = 1;
        voice: any = null;
        onstart: any;
        onend: any;
        onerror: any;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [
          {
            voiceURI: "local-en",
            name: "English",
            lang: "en-IN",
            localService: true,
          },
          {
            voiceURI: "local-hi",
            name: "Hindi",
            lang: "hi-IN",
            localService: true,
          },
        ],
        addEventListener() {},
        removeEventListener() {},
        cancel() {
          mock.cancelled++;
          mock.current = null;
        },
        speak(utterance: any) {
          mock.calls.push(utterance);
          mock.current = utterance;
          queueMicrotask(() => {
            if (mock.current !== utterance) return;
            if (mock.blocked) {
              utterance.onerror?.({ error: "not-allowed" });
            } else utterance.onstart?.();
          });
        },
      },
    });
  });
}
async function readyCloud(page: Page) {
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "speech-fixture",
          username: "speech",
          configured: true,
          model: "openai/gpt-oss-120b",
        },
      },
    }),
  );
  await page.goto("/?app=1&page=cloud");
  await expect(
    page.getByText("Make it yours in a minute.", { exact: true }),
  ).toHaveCount(0);
  await page.waitForFunction(async () => {
    const { useCloud } = await import(/* @vite-ignore */ "/src/lib/cloud.ts");
    return useCloud.getState().ready;
  });
}

test("cloud answers appear in full text and auto-speak beyond the old 600-character preview", async ({
  page,
}) => {
  await mockSpeech(page);
  const text =
    "Here is your plan. " +
    "Take the next useful step and review your progress. ".repeat(24) +
    "The final step is complete.";
  await page.route("**/api/ai/chat", (route) =>
    route.fulfill({
      json: { text, mode: "chat", model: "openai/gpt-oss-120b" },
    }),
  );
  await readyCloud(page);
  await page.getByLabel("Message cloud assistant").fill("Help me plan");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".cloud-answer")).toHaveText(text);
  await expect(
    page.getByRole("button", { name: "Stop reading reply", exact: true }),
  ).toBeVisible();
  const audio = await page.evaluate(() => {
    const mock = (window as any).__tts;
    for (let i = 0; i < 100 && mock.current; i++) mock.current.onend?.();
    return mock.calls.map((u: any) => ({
      text: u.text,
      lang: u.lang,
      rate: u.rate,
    }));
  });
  expect(audio.length).toBeGreaterThan(3);
  expect(audio.map((u: any) => u.text).join(" ")).toContain(
    "The final step is complete.",
  );
  expect(audio.every((u: any) => u.text.length <= 240)).toBe(true);
  await expect(
    page.getByRole("button", { name: "Read reply aloud", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Read reply aloud", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Stop reading reply", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Stop reading reply", exact: true })
    .click();
  await expect(page.locator(".cloud-answer")).toHaveText(text);
});

test("muting stops audio, keeps text, and still allows explicit replay", async ({
  page,
}) => {
  await mockSpeech(page);
  await page.route("**/api/ai/chat", (route) =>
    route.fulfill({ json: { text: "Your answer is ready." } }),
  );
  await readyCloud(page);
  await page
    .getByRole("button", { name: "Speak replies automatically" })
    .click();
  await expect(
    page.getByRole("button", { name: "Speak replies automatically" }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByLabel("Message cloud assistant").fill("Explain this");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".cloud-answer")).toHaveText(
    "Your answer is ready.",
  );
  expect(await page.evaluate(() => (window as any).__tts.calls.length)).toBe(0);
  await page
    .getByRole("button", { name: "Read reply aloud", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Stop reading reply", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Speak replies automatically" })
    .click();
  await page
    .getByRole("button", { name: "Speak replies automatically" })
    .click();
  await expect(
    page.getByRole("button", { name: "Read reply aloud", exact: true }),
  ).toBeVisible();
});

test("blocked browser audio explains replay and never removes the answer", async ({
  page,
}) => {
  await mockSpeech(page);
  await page.route("**/api/ai/chat", (route) =>
    route.fulfill({ json: { text: "A useful text answer." } }),
  );
  await readyCloud(page);
  await page.evaluate(() => {
    (window as any).__tts.blocked = true;
  });
  await page.getByLabel("Message cloud assistant").fill("Tell me something");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".reply-audio-error")).toContainText(
    "Your browser needs a tap",
  );
  await expect(page.locator(".cloud-answer")).toHaveText(
    "A useful text answer.",
  );
  await page.evaluate(() => {
    (window as any).__tts.blocked = false;
  });
  await page
    .getByRole("button", { name: "Read reply aloud", exact: true })
    .click();
  await expect(page.locator(".reply-audio-status")).toContainText("Speaking");
});

test("laptop speech uses full reply, selected voice and speed, and ignores stale completion events", async ({
  page,
}) => {
  await mockSpeech(page);
  await page.goto("/?app=1");
  const result = await page.evaluate(async () => {
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    const { replySpeaker, useSpeech } = await import(
      /* @vite-ignore */ "/src/lib/speech.ts"
    );
    link.stop();
    useStore.setState({
      online: true,
      page: "home",
      active: "reply-one",
      entries: [
        {
          id: "reply-one",
          text: "Question",
          time: Date.now(),
          steps: [],
          device: "fixture",
        },
      ],
      prefs: {
        ...useStore.getState().prefs,
        speak: true,
        speed: 1.3,
        voice: "local-en",
      },
    });
    await link.dispatch(
      {
        type: "cmd.result",
        task_id: "reply-one",
        ok: true,
        text: "The full answer is visible and spoken.",
        speech: "Short preview",
      },
      "fixture",
    );
    await Promise.resolve();
    const mock = (window as any).__tts,
      first = mock.calls[0];
    const lateEnd = first.onend;
    replySpeaker.speak("The next reply.", "new-reply", "laptop");
    await Promise.resolve();
    lateEnd();
    return {
      first: {
        text: first.text,
        lang: first.lang,
        rate: first.rate,
        voice: first.voice.voiceURI,
      },
      current: useSpeech.getState().id,
    };
  });
  expect(result.first).toEqual({
    text: "The full answer is visible and spoken.",
    lang: "en-IN",
    rate: 1.3,
    voice: "local-en",
  });
  expect(result.current).toBe("new-reply");
  await expect(page.locator(".latest-result")).toContainText(
    "The full answer is visible and spoken.",
  );
});

test("Hindi replies select a Hindi voice and markdown/code are adapted only for speech", async ({
  page,
}) => {
  await mockSpeech(page);
  await readyCloud(page);
  const result = await page.evaluate(async () => {
    const { replySpeaker, spokenText } = await import(
      /* @vite-ignore */ "/src/lib/speech.ts"
    );
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    useStore.getState().savePrefs({ voice: "", language: "en-IN" });
    replySpeaker.speak("नमस्ते, मैं आपकी मदद के लिए तैयार हूँ।", "hindi", "cloud");
    await Promise.resolve();
    const u = (window as any).__tts.calls[0];
    return {
      lang: u.lang,
      voice: u.voice.voiceURI,
      clean: spokenText(
        "## Hello **there**\n[Source](https://example.com)\n```js\nconsole.log('test')\n```",
      ),
    };
  });
  expect(result.lang).toBe("hi-IN");
  expect(result.voice).toBe("local-hi");
  expect(result.clean).toContain("Hello there");
  expect(result.clean).not.toContain("console.log");
  expect(result.clean).not.toContain("https://");
});

test("starting cloud dictation interrupts playback without sending anything", async ({
  page,
}) => {
  await mockSpeech(page);
  await readyCloud(page);
  await page.evaluate(async () => {
    window.SpeechRecognition = class {
      start() {}
      stop() {}
      abort() {}
    };
    const { replySpeaker } = await import(
      /* @vite-ignore */ "/src/lib/speech.ts"
    );
    replySpeaker.speak("A response in progress.", "interrupt", "cloud");
  });
  await page.getByRole("button", { name: "Dictate cloud message" }).click();
  expect(
    await page.evaluate(async () => {
      const { useSpeech } = await import(
        /* @vite-ignore */ "/src/lib/speech.ts"
      );
      return useSpeech.getState().status;
    }),
  ).toBe("idle");
  await expect(
    page.getByRole("button", { name: "Finish cloud dictation" }),
  ).toBeVisible();
});

for (const theme of ["dark", "light"])
  test(`spoken reply controls remain accessible on phone ${theme}`, async ({
    page,
  }) => {
    await mockSpeech(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await readyCloud(page);
    await page.evaluate(async (theme) => {
      const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
      const { useCloud } = await import(/* @vite-ignore */ "/src/lib/cloud.ts");
      useStore.getState().savePrefs({ theme });
      useCloud.setState({
        entries: [
          {
            id: "audio-fixture",
            text: "Can you help me?",
            result: "Yes. Let’s make a simple plan together.",
            time: Date.now(),
            mode: "chat",
          },
        ],
      });
    }, theme);
    await page.getByRole("button", { name: "Read reply aloud" }).click();
    await expect(page.locator(".reply-audio-status")).toContainText("Speaking");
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
    if (theme === "dark")
      await page.screenshot({
        path: "docs/screenshots/spoken-reply-phone.png",
        fullPage: true,
      });
  });

test("a late cloud response cannot speak private content after sign-out", async ({
  page,
}) => {
  await mockSpeech(page);
  await readyCloud(page);
  const result = await page.evaluate(async () => {
    const { sendCloud, resetCloud, useCloud } = await import(
      /* @vite-ignore */ "/src/lib/cloud.ts"
    );
    const original = window.fetch;
    let finish: ((response: Response) => void) | undefined;
    window.fetch = async (input, options) =>
      String(input).endsWith("/ai/chat")
        ? await new Promise<Response>((resolve) => {
            finish = resolve;
          })
        : original(input, options);
    const pending = sendCloud("A private request");
    resetCloud();
    useCloud.setState({
      user: {
        id: "another-user",
        username: "new",
        configured: true,
        model: "openai/gpt-oss-120b",
      },
    });
    finish!(
      new Response(
        JSON.stringify({ text: "Private content from the old account." }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    await pending;
    return {
      calls: (window as any).__tts.calls.length,
      entries: useCloud.getState().entries.length,
    };
  });
  expect(result).toEqual({ calls: 0, entries: 0 });
});
