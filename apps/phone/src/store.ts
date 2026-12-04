import { create } from "zustand";
import { get, set } from "idb-keyval";
export type Device = {
  id: string;
  pub: string;
  name: string;
  relay: string;
  default?: boolean;
};
export type Entry = {
  id: string;
  text: string;
  time: number;
  result?: string;
  cards?: any[];
  ok?: boolean;
  metrics?: any;
  steps: string[];
  device?: string;
};
export type OrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "executing"
  | "speaking"
  | "approval"
  | "error"
  | "offline";
export type Prefs = {
  language: string;
  speak: boolean;
  speed: number;
  theme: string;
  relay: string;
  voice: string;
};
const relay =
  import.meta.env.VITE_RELAY_URL ||
  (import.meta.env.PROD
    ? `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`
    : "ws://127.0.0.1:8000/ws");
export type GroqStatus = {
  configured: boolean;
  cloud?: boolean;
  models: Record<string, string>;
  tool_count: number;
  max_steps: number;
  max_completion_tokens: number;
};
interface State {
  hydrated: boolean;
  page: string;
  devices: Device[];
  selected: string;
  online: boolean;
  relayOnline: boolean;
  latency: number;
  lastSeen: number;
  orb: OrbState;
  active: string;
  entries: Entry[];
  approval: any;
  pair: any;
  error: string;
  toast: string;
  paused: boolean;
  groq: GroqStatus | null;
  cloudAck: {
    request_id: string;
    peer: string;
    ok: boolean;
    message: string;
  } | null;
  workspaceVersion: number;
  roots: string[];
  audit: any[];
  memory: Record<string, string>;
  prefs: Prefs;
  update: (data: Partial<State>) => void;
  saveDevices: (devices: Device[]) => Promise<void>;
  savePrefs: (prefs: Partial<Prefs>) => void;
  saveEntries: (entries: Entry[]) => void;
}
export const useStore = create<State>((setState, getState) => ({
  hydrated: false,
  page: "home",
  devices: [],
  selected: "",
  online: false,
  relayOnline: false,
  latency: 0,
  lastSeen: 0,
  orb: "offline",
  active: "",
  entries: [],
  approval: null,
  pair: null,
  error: "",
  toast: "",
  paused: false,
  groq: null,
  cloudAck: null,
  workspaceVersion: 0,
  roots: [],
  audit: [],
  memory: {},
  prefs: {
    language: "en-IN",
    speak: true,
    speed: 1,
    theme: "dark",
    relay,
    voice: "",
  },
  update: setState,
  saveDevices: async (devices) => {
    await set("devices-v1", devices);
    setState({ devices });
  },
  savePrefs: (value) => {
    const prefs = { ...getState().prefs, ...value };
    setState({ prefs });
    void set("prefs-v1", prefs);
  },
  saveEntries: (entries) => {
    setState({
      entries,
    }); /* Results and commands stay in memory; audit lives on the laptop. */
  },
}));
export async function hydrate() {
  const [devices, prefs] = await Promise.all([
    get<Device[]>("devices-v1"),
    get<Prefs>("prefs-v1"),
  ]);
  useStore.setState({
    hydrated: true,
    devices: devices || [],
    selected: devices?.find((d) => d.default)?.id || devices?.[0]?.id || "",
    prefs: { ...useStore.getState().prefs, ...prefs },
  });
}
