import { cloudApi, useCloud } from "./cloud";
import { link, validateRelay } from "./link";
import { useStore } from "../store";

export function setupProfile(relay: string, site = location.origin) {
  const origin = new URL(site);
  if (
    origin.protocol !== "https:" &&
    !(
      origin.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(origin.hostname)
    )
  )
    throw new Error(
      "Open your published HTTPS website to generate laptop setup.",
    );
  if (origin.origin !== site || origin.username || origin.password)
    throw new Error("Use a website origin without a path.");
  return { version: 1, site_url: site, relay_url: validateRelay(relay) };
}
export function downloadSetup() {
  const profile = setupProfile(
    useStore.getState().prefs.relay,
    useCloud.getState().siteUrl || location.origin,
  );
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "jarvis-laptop-setup.json";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function connectLaptopAI() {
  const state = useStore.getState();
  if (!state.online || state.active)
    throw new Error("Connect an idle paired laptop first.");
  if (state.workspaceVersion < 1)
    throw new Error(
      "Update and restart your laptop agent before configuring AI from this website.",
    );
  if (!useCloud.getState().user?.configured)
    throw new Error("Save your Groq key in Settings → AI connection first.");
  const owner = useCloud.getState().user?.id;
  const peer = state.selected,
    generation = link.generation;
  const session = link.sessions.get(peer);
  const data = await cloudApi("/ai/connections", "POST", { device: peer });
  try {
    if (
      useCloud.getState().user?.id !== owner ||
      !useStore.getState().online ||
      useStore.getState().selected !== peer ||
      link.generation !== generation ||
      link.sessions.get(peer) !== session
    )
      throw new Error("Laptop connection changed. Nothing was configured.");
    const request_id = crypto.randomUUID();
    await new Promise<void>((resolve, reject) => {
      let unsubscribe = () => {};
      const finish = (error?: Error) => {
        clearTimeout(timer);
        unsubscribe();
        error ? reject(error) : resolve();
      };
      const timer = setTimeout(
        () =>
          finish(
            new Error(
              "The laptop did not confirm AI setup. Update and restart the agent, then try again.",
            ),
          ),
        15000,
      );
      unsubscribe = useStore.subscribe((next) => {
        if (
          useCloud.getState().user?.id !== owner ||
          !next.online ||
          next.selected !== peer ||
          link.generation !== generation ||
          link.sessions.get(peer) !== session
        )
          finish(new Error("Laptop disconnected before confirming setup."));
        else if (
          next.cloudAck?.request_id === request_id &&
          next.cloudAck.peer === peer
        )
          finish(
            next.cloudAck.ok ? undefined : new Error(next.cloudAck.message),
          );
      });
      void link
        .send(
          {
            type: "settings.cloud.connect",
            request_id,
            endpoint: data.base_url,
            token: data.token,
          },
          peer,
        )
        .catch((e) =>
          finish(e instanceof Error ? e : new Error("Could not send setup.")),
        );
    });
  } catch (error) {
    await cloudApi("/ai/connections/" + data.id, "DELETE").catch(() => {});
    throw error;
  }
}

export type LocalAction = { name: string; arguments: Record<string, unknown> };
export function consoleAction(line: string): LocalAction {
  const match = line.trim().match(/^(\S+)(?:\s+([\s\S]*))?$/);
  const command = match?.[1] || "";
  let argument = match?.[2] || "";
  if (/^["']/.test(argument)) {
    const quote = argument[0];
    if (argument.length < 2 || argument.at(-1) !== quote)
      throw new Error("Close the quote around the file path or argument.");
    argument = argument.slice(1, -1);
  }
  if (/[\r\n\0]/.test(argument))
    throw new Error("Enter one command on a single line.");
  const actions: Record<string, LocalAction> = {
    status: { name: "system_status", arguments: {} },
    recent: { name: "recent_files", arguments: {} },
    pause: { name: "media_control", arguments: { action: "play_pause" } },
    next: { name: "media_control", arguments: { action: "next" } },
  };
  if (actions[command.toLowerCase()] && !argument)
    return actions[command.toLowerCase()];
  const paths: Record<string, string> = {
    list: "list_folder",
    read: "read_text",
    info: "file_info",
    open: "open_file",
  };
  if (paths[command.toLowerCase()] && argument)
    return {
      name: paths[command.toLowerCase()],
      arguments: { path: argument },
    };
  if (command.toLowerCase() === "find" && argument)
    return { name: "search_files", arguments: { query: argument } };
  if (command.toLowerCase() === "calculate" && argument)
    return { name: "calculate", arguments: { expression: argument } };
  if (
    ["volume", "brightness"].includes(command.toLowerCase()) &&
    /^\d{1,3}$/.test(argument) &&
    +argument <= 100
  )
    return {
      name:
        command.toLowerCase() === "volume" ? "set_volume" : "set_brightness",
      arguments: { level: +argument },
    };
  throw new Error(
    "Use status, recent, list PATH, read PATH, info PATH, open PATH, find NAME, calculate EXPRESSION, volume 0–100, brightness 0–100, pause, or next.",
  );
}
export const runLaptopAction = (label: string, action: LocalAction) => {
  if (useStore.getState().workspaceVersion < 1)
    return Promise.reject(
      new Error(
        "Update and restart the laptop agent to use file browsing and built-in console commands.",
      ),
    );
  return link.command(label, { action });
};
