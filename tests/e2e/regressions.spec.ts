import { navigate } from "./navigation";
import { test, expect } from "@playwright/test";

test("late results cannot dismiss another command approval", async ({
  page,
}) => {
  await page.goto("/?app=1");
  const result = await page.evaluate(async () => {
    const { Link, link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    const connection = new Link();
    const approval = {
      task_id: "current",
      approval_id: "permission",
      action: { tool: "power", arguments: { action: "shutdown" } },
    };
    useStore.setState({
      selected: "laptop",
      active: "current",
      orb: "approval",
      approval,
      prefs: { ...useStore.getState().prefs, speak: false },
      entries: [
        { id: "old", device: "laptop", text: "old task", time: 1, steps: [] },
        {
          id: "current",
          device: "laptop",
          text: "current task",
          time: 2,
          steps: [],
        },
      ],
    });
    await connection.dispatch(
      {
        type: "cmd.result",
        task_id: "old",
        ok: false,
        text: "Task cancelled.",
      },
      "laptop",
    );
    const state = useStore.getState();
    return {
      active: state.active,
      approval: state.approval?.approval_id,
      orb: state.orb,
    };
  });
  expect(result).toEqual({
    active: "current",
    approval: "permission",
    orb: "approval",
  });
});

test("invalid pairing code leaves connect enabled for retry", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await navigate(page, "Pair a device");
  await page
    .getByText("Connection settings (advanced)", { exact: true })
    .click();
  await page.getByLabel("Relay WebSocket URL").fill("ws://127.0.0.1:8001/ws");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(
    page.getByText("Relay connected", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Pairing code").fill("AAAAAA");
  await page
    .getByRole("button", { name: "Connect laptop", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("invalid");
  await expect(
    page.getByRole("button", { name: "Connect laptop", exact: true }),
  ).toBeEnabled();
});

test("failed local approval send does not permanently disable pairing", async ({
  page,
}) => {
  await page.goto("/?app=1");
  const approved = await page.evaluate(async () => {
    const { Link, link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    const connection = new Link();
    useStore.setState({
      pair: { peer: "laptop", code: "ABC234", stage: "compare" },
    });
    connection.control = async () => {
      throw new Error("offline");
    };
    await connection.approvePair().catch(() => {});
    return !!useStore.getState().pair.approved;
  });
  expect(approved).toBeFalsy();
});

test("reconnect retains explicitly selected relay even with old paired device", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await page.clock.install();
  await page.evaluate(async () => {
    const { Link, link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    const original = window.WebSocket;
    const urls: string[] = [];
    class Socket {
      static OPEN = 1;
      readyState = 1;
      onclose: any;
      onmessage: any;
      onerror: any;
      constructor(url: string) {
        urls.push(url);
      }
      close() {}
      send() {}
    }
    window.WebSocket = Socket as any;
    useStore.setState({
      devices: [
        {
          id: "old",
          pub: "test",
          name: "Old laptop",
          relay: "wss://old.example/ws",
        },
      ],
      selected: "old",
    });
    const connection = new Link();
    await connection.connect("wss://new.example/ws");
    connection.ws!.onclose!({} as CloseEvent);
    (window as any).review = { connection, urls, original };
  });
  await page.clock.runFor(1001);
  const urls = await page.evaluate(() => {
    const { connection, urls, original } = (window as any).review;
    connection.stop();
    window.WebSocket = original;
    return urls;
  });
  expect(urls).toEqual(["wss://new.example/ws", "wss://new.example/ws"]);
});

test("queued commands never silently move to a replacement session", async ({
  page,
}) => {
  await page.goto("/?app=1");
  const result = await page.evaluate(async () => {
    const { Link, link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    link.stop();
    const connection = new Link();
    let release: any;
    let writes = 0;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    const session = { seal: async () => pending };
    connection.sessions.set("laptop", session as any);
    connection.ws = { readyState: WebSocket.OPEN, send: () => writes++ } as any;
    const sent = connection
      .send({ type: "cmd.request", text: "lock laptop" }, "laptop")
      .then(
        () => "delivered",
        (e) => e.message,
      );
    await Promise.resolve();
    await Promise.resolve();
    connection.sessions.set("laptop", { seal: async () => ({}) } as any);
    release({});
    return { message: await sent, writes };
  });
  expect(result.writes).toBe(0);
  expect(result.message).toContain("Session changed");
});

test("approval expires according to wall clock after the app sleeps", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await page.clock.install();
  await page.evaluate(async () => {
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    useStore.setState({
      active: "task",
      approval: {
        task_id: "task",
        approval_id: "id",
        reason: "test",
        expires_in: 60,
        action: { tool: "screenshot", arguments: {}, risk: 2 },
      },
    });
  });
  await expect(page.getByLabel("Slide to approve")).toBeEnabled();
  await page.clock.fastForward(61000);
  await expect(page.getByLabel("Slide to approve")).toBeDisabled();
  await expect(page.getByText("0s remaining")).toBeVisible();
});

for (const scenario of ["interim", "error", "final"]) {
  test(`voice ${scenario} transcripts authorize commands only when final and successful`, async ({
    page,
  }) => {
    await page.goto("/?app=1");
    const commands = await page.evaluate(async (scenario) => {
      const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
      const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
      const { voice } = await import(/* @vite-ignore */ "/src/lib/voice.ts");
      link.stop();
      const commands: string[] = [];
      link.command = async (text) => {
        commands.push(text);
      };
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
        },
      });
      Object.defineProperty(navigator, "wakeLock", {
        configurable: true,
        value: undefined,
      });
      window.AudioContext = class {
        createAnalyser() {
          return {
            fftSize: 256,
            frequencyBinCount: 16,
            getByteFrequencyData(data: Uint8Array) {
              data.fill(0);
            },
          };
        }
        createMediaStreamSource() {
          return { connect() {} };
        }
        async close() {}
      } as any;
      window.SpeechRecognition = class {
        start() {}
        stop() {}
        abort() {}
      } as any;
      useStore.setState({ online: true, paused: false, active: "" });
      await voice.start();
      const recognition = voice.recognition;
      recognition.onresult({
        results: [
          { 0: { transcript: "Lock laptop" }, isFinal: scenario !== "interim" },
        ],
      });
      if (scenario === "error") recognition.onerror({ error: "network" });
      recognition.onend();
      await Promise.resolve();
      return commands;
    }, scenario);
    expect(commands).toEqual(scenario === "final" ? ["Lock laptop"] : []);
  });
}

test("malformed search and plugin cards cannot remove emergency controls", async ({
  page,
}) => {
  await page.goto("/?app=1");
  await page.evaluate(async () => {
    const { link } = await import(/* @vite-ignore */ "/src/lib/link.ts");
    const { useStore } = await import(/* @vite-ignore */ "/src/store.ts");
    link.stop();
    useStore.setState({
      entries: [
        {
          id: "malformed",
          text: "Search results",
          time: 1,
          steps: [],
          result: "A response with malformed cards.",
          cards: [
            {
              type: "links",
              items: [
                { title: "Invalid URL", url: "https://" },
                { title: "Valid result", url: "https://example.com" },
              ],
            },
            { type: "files", items: { invalid: true } },
          ],
        },
      ],
    });
  });
  await expect(
    page.getByRole("link", { name: "Valid result" }),
  ).toHaveAttribute("href", "https://example.com/");
  await expect(
    page.getByText("This result card could not be displayed.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Emergency stop" }).click();
  await expect(
    page.getByRole("heading", { name: "Stop all execution?" }),
  ).toBeVisible();
});
