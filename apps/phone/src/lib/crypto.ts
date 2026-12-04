import { get, set } from "idb-keyval";
export type Packet = Record<string, any>;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function sorted(value: any): any {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sorted(value[k])]),
    );
  return value;
}
export const canonical = (v: any) => encoder.encode(JSON.stringify(sorted(v)));
export const b64 = (v: ArrayBuffer | Uint8Array) => {
  const bytes = new Uint8Array(v as ArrayBuffer);
  let s = "";
  for (const n of bytes) s += String.fromCharCode(n);
  return btoa(s);
};
export const unb64 = (v: string) =>
  Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
export const sha = async (v: Uint8Array) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", v as BufferSource));
export async function deviceId(pub: string, phone = true) {
  const h = await sha(unb64(pub));
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,
    value = 0,
    out = "";
  for (const byte of h) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return (phone ? "ph_" : "lp_") + out.toLowerCase().slice(0, 10);
}
export class Identity {
  constructor(
    public keys: CryptoKeyPair,
    public pub: string,
    public id: string,
  ) {}
  static async load() {
    let keys = await get<CryptoKeyPair>("identity-v1");
    if (!keys) {
      keys = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign", "verify"],
      );
      await set("identity-v1", keys);
    }
    const pub = b64(await crypto.subtle.exportKey("raw", keys.publicKey));
    return new Identity(keys, pub, await deviceId(pub));
  }
  async sign(value: Packet) {
    const { sig: _sig, ...data } = value;
    const sig = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      this.keys.privateKey,
      canonical(data),
    );
    return { ...data, sig: b64(sig) };
  }
  control(type: string, to = "", fields: Packet = {}) {
    return this.sign({
      v: 1,
      type,
      from: this.id,
      to,
      id: crypto.randomUUID(),
      ts: Math.floor(Date.now() / 1000),
      ...fields,
    });
  }
}
export async function verify(pub: string, msg: Packet) {
  const { sig, ...data } = msg;
  const key = await crypto.subtle.importKey(
    "raw",
    unb64(pub),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  if (
    !(await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      unb64(sig),
      canonical(data),
    ))
  )
    throw new Error("Invalid peer signature");
}
export function fresh(msg: Packet) {
  if (
    !Number.isSafeInteger(msg.ts) ||
    Math.abs(Date.now() / 1000 - msg.ts) > 60
  )
    throw new Error("Expired message");
}
export async function sas(a: string, b: string, code: string) {
  const hash = await sha(canonical({ code, keys: [a, b].sort() }));
  return String(new DataView(hash.buffer).getUint32(0) % 10000).padStart(
    4,
    "0",
  );
}
export async function ephemeral() {
  return crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );
}
export async function derive(
  keys: CryptoKeyPair,
  peer: string,
  hello: Packet,
  accept: Packet,
) {
  const pub = await crypto.subtle.importKey(
    "raw",
    unb64(peer),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: pub },
    keys.privateKey,
    256,
  );
  const material = await crypto.subtle.importKey("raw", shared, "HKDF", false, [
    "deriveBits",
  ]);
  const salt = await sha(
    canonical({
      hello: hello.nonce,
      accept: accept.nonce,
      sid: hello.id,
      phone: hello.from,
      laptop: accept.from,
    }),
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt,
        info: encoder.encode("jarvis-link/session/v1"),
      },
      material,
      512,
    ),
  );
}
export class Session {
  sent = 0;
  received = 0;
  constructor(
    public identity: Identity,
    public peer: string,
    public pub: string,
    public sid: string,
    public keys: Uint8Array,
  ) {}
  async seal(payload: Packet) {
    const header = {
      v: 1,
      id: crypto.randomUUID(),
      from: this.identity.id,
      to: this.peer,
      sid: this.sid,
      seq: ++this.sent,
      ts: Math.floor(Date.now() / 1000),
      nonce: b64(crypto.getRandomValues(new Uint8Array(12))),
    };
    const key = await crypto.subtle.importKey(
      "raw",
      this.keys.slice(0, 32),
      "AES-GCM",
      false,
      ["encrypt"],
    );
    const ct = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: unb64(header.nonce),
        additionalData: canonical(header),
      },
      key,
      canonical(payload),
    );
    return this.identity.sign({ ...header, ct: b64(ct) });
  }
  async open(msg: Packet) {
    fresh(msg);
    if (
      msg.v !== 1 ||
      msg.from !== this.peer ||
      msg.to !== this.identity.id ||
      msg.sid !== this.sid ||
      !Number.isSafeInteger(msg.seq) ||
      msg.seq <= this.received
    )
      throw new Error("Replay or session mismatch");
    if (unb64(msg.nonce).byteLength !== 12)
      throw new Error("Invalid AES-GCM nonce");
    await verify(this.pub, msg);
    const { sig: _sig, ct, ...header } = msg;
    const key = await crypto.subtle.importKey(
      "raw",
      this.keys.slice(32),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const clear = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: unb64(msg.nonce),
        additionalData: canonical(header),
      },
      key,
      unb64(ct),
    );
    const value = JSON.parse(decoder.decode(clear));
    this.received = msg.seq;
    return value;
  }
}
