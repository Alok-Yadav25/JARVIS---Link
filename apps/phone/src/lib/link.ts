import {
  Identity,
  Session,
  ephemeral,
  derive,
  b64,
  verify,
  fresh,
  sas,
  deviceId,
  type Packet,
} from "./crypto";
import { replySpeaker } from "./speech";
import { useStore, type Device } from "../store";
let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string) {
  useStore.setState({ toast: text });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => useStore.setState({ toast: "" }), 5000);
}
export function validateRelay(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "wss:" &&
    !(
      url.protocol === "ws:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    )
  )
    throw new Error(
      "Use wss:// for a remote relay. ws:// is allowed only on localhost.",
    );
  if (url.username || url.password || url.search || url.hash)
    throw new Error(
      "Relay URL must not contain credentials or query parameters.",
    );
  return url.href;
}
export class Link {
  identity?: Identity;
  identityReady?: Promise<Identity>;
  ws?: WebSocket;
  sessions = new Map<string, Session>();
  handshakes = new Map<
    string,
    { keys: CryptoKeyPair; hello: Packet; at: number }
  >();
  url = "";
  retry?: ReturnType<typeof setTimeout>;
  heartbeat?: ReturnType<typeof setInterval>;
  stopped = false;
  inbound: Promise<void> = Promise.resolve();
  outbound: Promise<void> = Promise.resolve();
  delay = 1000;
  generation = 0;
  pairTimer?: ReturnType<typeof setTimeout>;
  seenAt = new Map<string, number>();
  stop() {
    this.stopped = true;
    this.generation++;
    clearTimeout(this.retry);
    clearTimeout(this.pairTimer);
    clearInterval(this.heartbeat);
    this.ws?.close();
    this.ws = undefined;
    this.sessions.clear();
    this.handshakes.clear();
    this.seenAt.clear();
    this.markDisconnected();
    useStore.setState({ relayOnline: false, pair: null });
  }
  markDisconnected(
    text = "Connection lost. Outcome unknown; check the laptop audit before retrying.",
  ) {
    replySpeaker.stop("laptop");
    const state = useStore.getState();
    if (state.active)
      state.saveEntries(
        state.entries.map((e) =>
          e.id === state.active ? { ...e, ok: false, result: text } : e,
        ),
      );
    useStore.setState({
      online: false,
      groq: null,
      workspaceVersion: 0,
      orb: "offline",
      active: "",
      approval: null,
    });
  }
  async connect(relay?: string) {
    const state = useStore.getState();
    const url = validateRelay(
      relay ||
        state.devices.find((d) => d.id === state.selected)?.relay ||
        state.prefs.relay,
    );
    const generation = ++this.generation;
    this.url = url;
    this.stopped = false;
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.ws?.close();
    this.sessions.clear();
    this.seenAt.clear();
    this.handshakes.clear();
    this.markDisconnected();
    useStore.setState({ online: false, relayOnline: false, orb: "offline" });
    this.identityReady ||= this.identity
      ? Promise.resolve(this.identity)
      : Identity.load();
    this.identity = await this.identityReady;
    if (generation !== this.generation) return;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onmessage = (e) => {
      this.inbound = this.inbound
        .then(async () => {
          if (generation === this.generation)
            await this.receive(JSON.parse(e.data));
        })
        .catch(() => toast("A message failed security verification."));
    };
    ws.onclose = () => {
      if (generation !== this.generation) return;
      this.markDisconnected();
      useStore.setState({
        online: false,
        relayOnline: false,
        orb: "offline",
        approval: null,
        active: "",
      });
      this.sessions.clear();
      this.seenAt.clear();
      this.handshakes.clear();
      clearInterval(this.heartbeat);
      if (!this.stopped) {
        this.retry = setTimeout(
          () => void this.connect(this.url).catch((e) => toast(e.message)),
          this.delay,
        );
        this.delay = Math.min(this.delay * 2, 30000);
      }
    };
    ws.onerror = () => {
      if (
        generation === this.generation &&
        ["home", "workspace", "devices"].includes(useStore.getState().page)
      )
        toast("Relay unavailable. Retrying automatically…");
    };
  }
  raw(msg: Packet, generation = this.generation) {
    if (generation !== this.generation)
      throw new Error("Connection changed; command was not retried.");
    if (this.ws?.readyState !== WebSocket.OPEN)
      throw new Error("Relay is offline. Start the relay or check its URL.");
    this.ws.send(JSON.stringify(msg));
  }
  async control(type: string, to = "", data: Packet = {}) {
    const generation = this.generation;
    this.raw(await this.identity!.control(type, to, data), generation);
  }
  async hello(device: Device) {
    if (
      validateRelay(device.relay) !== this.url ||
      this.sessions.has(device.id)
    )
      return;
    const generation = this.generation;
    const pending = this.handshakes.get(device.id);
    if (pending && Date.now() - pending.at < 10000) return;
    const keys = await ephemeral();
    const hello = await this.identity!.control("session.hello", device.id, {
      nonce: b64(crypto.getRandomValues(new Uint8Array(32))),
      eph: b64(await crypto.subtle.exportKey("raw", keys.publicKey)),
    });
    if (generation !== this.generation) return;
    this.handshakes.set(device.id, { keys, hello, at: Date.now() });
    this.raw(hello, generation);
  }
  async receive(msg: Packet) {
    const generation = this.generation;
    if (msg.type === "relay.challenge")
      await this.control("register", "", {
        pub: this.identity!.pub,
        role: "phone",
        name: "My Phone",
        challenge: msg.challenge,
      });
    else if (msg.type === "relay.ready") {
      this.delay = 1000;
      useStore.setState({ relayOnline: true, error: "" });
      for (const device of useStore.getState().devices)
        await this.hello(device);
      this.heartbeat = setInterval(() => void this.tick(), 15000);
    } else if (msg.type === "relay.error") {
      useStore.setState({ error: msg.message });
      if (useStore.getState().pair?.stage === "searching") {
        clearTimeout(this.pairTimer);
        useStore.setState({ pair: null });
      }
      toast(msg.message);
    } else if (msg.type === "relay.unavailable") {
      this.handshakes.delete(msg.peer);
    } else if (msg.type === "pair.peer") {
      const current = useStore.getState().pair;
      if (
        !current ||
        current.code !== msg.code ||
        (current.expectedPeer && current.expectedPeer !== msg.peer) ||
        (await deviceId(msg.pub, false)) !== msg.peer
      )
        throw new Error("Invalid pairing peer");
      const digits = await sas(this.identity!.pub, msg.pub, msg.code);
      if (
        generation !== this.generation ||
        useStore.getState().pair?.code !== current.code
      )
        return;
      useStore.setState({
        pair: {
          ...current,
          peer: msg.peer,
          pub: msg.pub,
          name: msg.name,
          sas: digits,
          stage: "compare",
        },
      });
    } else if (msg.type === "pair.accept") {
      const pair = useStore.getState().pair;
      if (
        !pair?.approved ||
        msg.from !== pair.peer ||
        msg.to !== this.identity!.id ||
        msg.code !== pair.code ||
        msg.pub !== pair.pub
      )
        throw new Error("Unexpected pairing approval");
      fresh(msg);
      await verify(pair.pub, msg);
      if (generation !== this.generation || useStore.getState().pair !== pair)
        return;
      const devices = useStore.getState().devices;
      const device = {
        id: msg.from,
        pub: pair.pub,
        name: pair.name,
        relay: this.url,
        default: devices.length === 0,
      };
      await useStore
        .getState()
        .saveDevices([...devices.filter((d) => d.id !== device.id), device]);
      if (generation !== this.generation) return;
      clearTimeout(this.pairTimer);
      useStore.setState({
        selected: device.id,
        pair: { ...pair, stage: "success" },
        groq: null,
        roots: [],
        memory: {},
        audit: [],
        latency: 0,
        paused: false,
      });
      await this.hello(device);
    } else if (msg.type === "session.accept") {
      const device = useStore.getState().devices.find((d) => d.id === msg.from);
      const pending = this.handshakes.get(msg.from);
      if (
        !device ||
        !pending ||
        msg.to !== this.identity!.id ||
        msg.sid !== pending.hello.id
      )
        throw new Error("Invalid handshake");
      fresh(msg);
      await verify(device.pub, msg);
      const keys = await derive(pending.keys, msg.eph, pending.hello, msg);
      if (
        generation !== this.generation ||
        this.handshakes.get(device.id) !== pending
      )
        return;
      this.sessions.set(
        device.id,
        new Session(
          this.identity!,
          device.id,
          device.pub,
          pending.hello.id,
          keys,
        ),
      );
      this.handshakes.delete(device.id);
    } else if (msg.ct) {
      const session = this.sessions.get(msg.from);
      if (!session) return;
      const payload = await session.open(msg);
      if (
        generation !== this.generation ||
        this.sessions.get(msg.from) !== session
      )
        return;
      this.seenAt.set(msg.from, Date.now());
      if (msg.from === useStore.getState().selected)
        await this.dispatch(payload, msg.from);
    }
  }
  async tick() {
    try {
      await this.control("ping");
      const state = useStore.getState();
      for (const peer of this.sessions.keys()) {
        if (Date.now() - (this.seenAt.get(peer) || 0) > 45000) {
          this.sessions.delete(peer);
          this.seenAt.delete(peer);
          if (peer === state.selected) this.markDisconnected();
        }
      }
      for (const device of state.devices) {
        if (this.sessions.has(device.id))
          await this.send({ type: "ping", sent: Date.now() }, device.id);
        else await this.hello(device);
      }
    } catch {
      /* reconnect handler owns retry */
    }
  }
  send(payload: Packet, target?: string): Promise<void> {
    const peer = target || useStore.getState().selected;
    const generation = this.generation;
    const session = this.sessions.get(peer);
    // Serialize encryption and transmission so sequence numbers cannot arrive out of order.
    const operation = this.outbound
      .catch(() => {})
      .then(async () => {
        if (!session) throw new Error("Connect a paired laptop first.");
        if (
          generation !== this.generation ||
          session !== this.sessions.get(peer)
        )
          throw new Error("Session changed; command was not retried.");
        const packet = await session.seal(payload);
        if (session !== this.sessions.get(peer))
          throw new Error("Session changed; command was not retried.");
        this.raw(packet, generation);
      });
    this.outbound = operation;
    return operation;
  }
  async dispatch(payload: Packet, peer: string) {
    const state = useStore.getState();
    const type = payload.type;
    if (type === "session.ready" || type === "pong") {
      useStore.setState({
        online: true,
        lastSeen: Date.now(),
        paused: !!payload.paused,
        ...(type === "session.ready"
          ? {
              roots: payload.allowed_roots || [],
              workspaceVersion: payload.workspace_version || 0,
              groq: payload.groq || null,
              orb: "idle",
              active: "",
            }
          : {}),
        ...(type === "pong"
          ? { latency: Math.max(0, Date.now() - payload.sent) }
          : {}),
      });
    } else if (type === "cmd.progress" || type === "cmd.transcript") {
      if (payload.task_id !== state.active) return;
      useStore.setState({ orb: "executing" });
      useStore.getState().saveEntries(
        state.entries.map((e) =>
          e.id === payload.task_id
            ? {
                ...e,
                ...(type === "cmd.transcript"
                  ? { text: payload.text }
                  : { steps: [...e.steps, payload.text] }),
              }
            : e,
        ),
      );
    } else if (type === "cmd.confirm_required") {
      if (payload.task_id !== state.active) return;
      useStore.setState({ approval: payload, orb: "approval" });
      navigator.vibrate?.([60, 40, 60]);
    } else if (type === "cmd.result") {
      useStore.getState().saveEntries(
        state.entries.map((e) =>
          e.id === payload.task_id && e.device === peer
            ? {
                ...e,
                result: payload.text,
                cards: payload.cards || [],
                ok: payload.ok,
                metrics: payload.metrics,
              }
            : e,
        ),
      );
      if (payload.task_id !== state.active) return;
      useStore.setState({
        active: state.active === payload.task_id ? "" : state.active,
        approval: null,
        orb: state.paused ? "idle" : payload.ok ? "idle" : "error",
      });
      if (
        payload.ok &&
        ["home", "workspace"].includes(useStore.getState().page)
      )
        replySpeaker.auto(
          String(payload.text || ""),
          "laptop:" + payload.task_id,
          "laptop",
        );
    } else if (type === "event.notify") toast(payload.text);
    else if (type === "event.paused") {
      useStore.setState({
        paused: true,
        active: "",
        approval: null,
        orb: "idle",
      });
      replySpeaker.stop();
      toast(payload.text);
    } else if (type === "audit.result")
      useStore.setState({ audit: payload.items });
    else if (type === "settings.cloud.result")
      useStore.setState({
        cloudAck: {
          request_id: payload.request_id,
          peer,
          ok: payload.ok === true,
          message: String(payload.message || "Laptop AI setup failed."),
        },
      });
    else if (type === "settings.result")
      useStore.setState({
        roots: payload.allowed_roots || state.roots,
        groq: payload.groq || state.groq,
        workspaceVersion: payload.workspace_version ?? state.workspaceVersion,
        memory: payload.memory || {},
      });
    else if (type === "device.revoked") {
      this.sessions.delete(peer);
      await state.saveDevices(state.devices.filter((d) => d.id !== peer));
      useStore.setState({
        online: false,
        selected: "",
        orb: "offline",
        active: "",
        approval: null,
        groq: null,
        roots: [],
        memory: {},
        audit: [],
      });
      toast("Phone revoked from this laptop.");
    }
  }
  async pairInvite(
    invite: import("./pairingInvite").PairingInvite,
    signal?: AbortSignal,
  ) {
    if (invite.expires_at && invite.expires_at * 1000 <= Date.now())
      throw new Error("Pairing invitation expired. Run jarvis pair again.");
    const relay = validateRelay(invite.relay);
    if (signal?.aborted) throw new Error("Pairing cancelled.");
    if (this.url !== relay || !useStore.getState().relayOnline) {
      useStore.getState().savePrefs({ relay });
      await this.connect(relay);
      const generation = this.generation;
      await new Promise<void>((resolve, reject) => {
        let unsubscribe = () => {};
        const done = (error?: Error) => {
          clearTimeout(timer);
          unsubscribe();
          signal?.removeEventListener("abort", cancel);
          error ? reject(error) : resolve();
        };
        const cancel = () => done(new Error("Pairing cancelled."));
        const timer = setTimeout(
          () =>
            done(
              new Error(
                "Relay did not connect. Check the laptop QR site and relay URLs.",
              ),
            ),
          20000,
        );
        signal?.addEventListener("abort", cancel, { once: true });
        unsubscribe = useStore.subscribe((state) => {
          if (this.generation !== generation)
            done(new Error("Connection changed. Scan again."));
          else if (state.relayOnline) done();
        });
        if (signal?.aborted) cancel();
        else if (useStore.getState().relayOnline) done();
      });
    }
    if (signal?.aborted) throw new Error("Pairing cancelled.");
    if (invite.expires_at && invite.expires_at * 1000 <= Date.now())
      throw new Error("Pairing invitation expired. Scan a new QR.");
    await this.pair(invite.code, invite.laptop);
  }
  async pair(code: string, expectedPeer?: string) {
    if (useStore.getState().active)
      throw new Error("Finish or cancel the active task before pairing.");
    code = code.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code))
      throw new Error("Enter the six-character code shown on your laptop.");
    if (!useStore.getState().relayOnline)
      throw new Error("Connect to the relay first. Check Settings.");
    useStore.setState({
      pair: { code, stage: "searching", expectedPeer },
      error: "",
    });
    try {
      await this.control("pair.join", "", { code });
    } catch (error) {
      useStore.setState({ pair: null });
      throw error;
    }
    clearTimeout(this.pairTimer);
    this.pairTimer = setTimeout(() => {
      if (useStore.getState().pair?.stage !== "success") {
        useStore.setState({ pair: null });
        toast("Pairing expired. Run jarvis pair again on the laptop.");
      }
    }, 120000);
  }
  async approvePair() {
    const pair = useStore.getState().pair;
    if (!pair?.peer) return;
    await this.control("pair.approve", pair.peer, {
      code: pair.code,
      approved: true,
    });
    if (useStore.getState().pair === pair)
      useStore.setState({ pair: { ...pair, approved: true } });
  }
  async command(text: string, extra: Packet = {}) {
    const state = useStore.getState();
    if (!state.online || state.paused || state.active)
      throw new Error(
        state.paused
          ? "Execution paused. Resume locally on the laptop."
          : state.active
            ? "Wait for the active task or cancel it."
            : "Pair and connect a laptop to send commands.",
      );
    const id = crypto.randomUUID();
    state.saveEntries(
      [
        { id, text, time: Date.now(), steps: [], device: state.selected },
        ...state.entries,
      ].slice(0, 100),
    );
    useStore.setState({ active: id, orb: "thinking", error: "" });
    try {
      await this.send({
        type: "cmd.request",
        task_id: id,
        text,
        language: state.prefs.language,
        ...extra,
      });
    } catch (e) {
      const current = useStore.getState();
      current.saveEntries(
        current.entries.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                ok: false,
                result:
                  "Could not confirm delivery. Check the laptop audit before retrying.",
              }
            : entry,
        ),
      );
      useStore.setState({ active: "", orb: "error" });
      throw e;
    }
    return id;
  }
  async select(device: Device) {
    if (useStore.getState().active)
      throw new Error(
        "Finish or cancel the active task before switching laptops.",
      );
    if (
      useStore.getState().selected === device.id &&
      useStore.getState().online
    )
      return;
    useStore.setState({
      selected: device.id,
      online: false,
      groq: null,
      orb: "offline",
      active: "",
      approval: null,
      roots: [],
      memory: {},
      audit: [],
      latency: 0,
      paused: false,
    });
    if (device.relay !== this.url) await this.connect(device.relay);
    else {
      this.sessions.delete(device.id);
      this.handshakes.delete(device.id);
      await this.hello(device);
    }
  }
}
export const link = new Link();
export async function safely(action: () => any) {
  try {
    await action();
  } catch (e) {
    toast(e instanceof Error ? e.message : "Action failed.");
  }
}
