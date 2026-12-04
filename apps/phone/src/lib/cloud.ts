import { create } from "zustand";
import { useStore } from "../store";
import { replySpeaker } from "./speech";

export type CloudUser = {
  id: string;
  username: string;
  configured: boolean;
  model: string;
};
export type CloudEntry = {
  id: string;
  text: string;
  result?: string;
  error?: string;
  time: number;
  mode: string;
};
type CloudState = {
  ready: boolean;
  user: CloudUser | null;
  unavailable: string;
  siteUrl: string;
  entries: CloudEntry[];
  pending: boolean;
  draft: string;
  mode: string;
};
export const useCloud = create<CloudState>(() => ({
  ready: false,
  user: null,
  unavailable: "",
  siteUrl: "",
  entries: [],
  pending: false,
  draft: "",
  mode: "chat",
}));
let accountEpoch = 0;
export class CloudApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "CloudApiError";
  }
}
export async function cloudApi(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(
    () => {
      timedOut = true;
      controller.abort();
    },
    path === "/ai/chat" ? 100000 : 30000,
  );
  try {
    const response = await fetch("/api" + path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(useCloud.getState().user
          ? { "X-Jarvis-Account": useCloud.getState().user!.id }
          : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.headers.get("Content-Type")?.includes("json"))
      throw new CloudApiError(
        "The account backend is not connected to this website. Open the full hosted app or contact the site owner.",
        503,
      );
    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new CloudApiError(
        "The service returned an invalid response. Please retry.",
        502,
      );
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new CloudApiError(
        "The service returned an invalid response. Please retry.",
        502,
      );
    if (response.ok) {
      const accountResponse = path === "/account" && method === "GET";
      const authResponse = ["/account/login", "/account/register"].includes(
        path,
      );
      if (accountResponse || authResponse) {
        const user = data.user;
        const valid =
          user &&
          typeof user.id === "string" &&
          user.id.length > 0 &&
          typeof user.username === "string" &&
          typeof user.configured === "boolean";
        if (!(accountResponse && user === null) && !valid)
          throw new CloudApiError(
            "The account service returned an invalid response. Please retry.",
            502,
          );
      }
      if (
        path === "/ai/chat" &&
        (typeof data.text !== "string" || !data.text.trim())
      )
        throw new CloudApiError(
          "The assistant returned an invalid response. Please retry your message.",
          502,
        );
    }
    if (data.site_url) {
      try {
        const url = new URL(data.site_url);
        if (
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["127.0.0.1", "localhost"].includes(url.hostname))
        )
          useCloud.setState({ siteUrl: url.origin });
      } catch {
        /* Do not use malformed server addresses. */
      }
    }
    if (!response.ok) {
      if (response.headers.get("x-session-expired") === "1") resetCloud();
      throw new CloudApiError(
        typeof data.detail === "string"
          ? data.detail
          : "The account service is unavailable. Please retry shortly.",
        response.status,
        data.fields || {},
      );
    }
    return data;
  } catch (error) {
    if (error instanceof CloudApiError) throw error;
    if (timedOut)
      throw new CloudApiError(
        "The service took too long to respond. It may be waking up. Please retry.",
      );
    if (signal?.aborted) throw error;
    throw new CloudApiError(
      "Could not reach the account service. Check your connection and retry.",
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
export async function authenticateCloud(
  username: string,
  password: string,
  register: boolean,
) {
  accountEpoch++;
  const data = await cloudApi(
    register ? "/account/register" : "/account/login",
    "POST",
    { username: username.trim(), password },
  );
  const verified = await cloudApi("/account");
  if (!verified.user || verified.user.id !== data.user?.id)
    throw new CloudApiError(
      "Your browser did not keep the sign-in cookie. Allow cookies for this site, then sign in again.",
    );
  resetCloud();
  useCloud.setState({ ready: true, user: verified.user, unavailable: "" });
  return verified.user;
}
export function resetCloud() {
  accountEpoch++;
  replySpeaker.stop("cloud");
  cancelCloud();
  useCloud.setState({
    user: null,
    entries: [],
    pending: false,
    draft: "",
    mode: "chat",
  });
}
export async function refreshCloud() {
  const epoch = ++accountEpoch;
  try {
    const { user } = await cloudApi("/account");
    if (epoch !== accountEpoch) return;
    if (useCloud.getState().user?.id !== user?.id) {
      cancelCloud();
      useCloud.setState({ entries: [], draft: "", mode: "chat" });
    }
    useCloud.setState({ ready: true, user, unavailable: "" });
  } catch (error) {
    if (epoch !== accountEpoch) return;
    if (error instanceof CloudApiError && error.status === 401) resetCloud();
    useCloud.setState({
      ready: true,
      unavailable: error instanceof Error ? error.message : "Cloud unavailable",
    });
  }
}
let request: AbortController | undefined;
let generation = 0;
export async function sendCloud(text: string, mode = "chat") {
  const state = useCloud.getState();
  if (state.pending)
    throw new Error("Finish or cancel the current cloud request first.");
  if (!state.user?.configured)
    throw new Error(
      "Sign in and add your Groq key in Settings → AI connection.",
    );
  replySpeaker.stop();
  const id = crypto.randomUUID(),
    current = ++generation;
  request = new AbortController();
  const history = state.entries
    .filter((e) => e.result)
    .slice(-5)
    .flatMap((e) => [
      { role: "user", content: e.text.slice(0, 8000) },
      { role: "assistant", content: e.result!.slice(0, 8000) },
    ]);
  useCloud.setState({
    pending: true,
    entries: [...state.entries, { id, text, mode, time: Date.now() }],
  });
  try {
    const result = await cloudApi(
      "/ai/chat",
      "POST",
      { prompt: text, mode, history },
      request.signal,
    );
    if (
      current !== generation ||
      useCloud.getState().user?.id !== state.user?.id
    )
      return;
    useCloud.setState((s) => ({
      entries: s.entries.map((e) =>
        e.id === id ? { ...e, result: result.text } : e,
      ),
    }));
    if (useStore.getState().page === "cloud")
      replySpeaker.auto(result.text, "cloud:" + id, "cloud");
  } catch (error) {
    if (
      current !== generation ||
      useCloud.getState().user?.id !== state.user?.id
    )
      return;
    useCloud.setState((s) => ({
      entries: s.entries.map((e) =>
        e.id === id
          ? {
              ...e,
              error: error instanceof Error ? error.message : "Request failed",
            }
          : e,
      ),
    }));
  } finally {
    if (current === generation) {
      request = undefined;
      useCloud.setState({ pending: false });
    }
  }
}
export function cancelCloud() {
  replySpeaker.stop("cloud");
  if (!request) return;
  generation++;
  request.abort();
  request = undefined;
  void cloudApi("/ai/cancel", "POST").catch(() => {});
  useCloud.setState((s) => ({
    pending: false,
    entries: s.entries.map((e) =>
      !e.result && !e.error
        ? {
            ...e,
            error:
              "Cancelled. Groq may already have processed part of this request.",
          }
        : e,
    ),
  }));
}
