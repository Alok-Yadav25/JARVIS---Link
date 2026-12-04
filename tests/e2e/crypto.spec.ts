import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
function bridge(value: any) {
  return JSON.parse(
    execFileSync(".venv/bin/python", ["scripts/crypto_bridge.py"], {
      input: JSON.stringify(value),
      encoding: "utf8",
      env: { ...process.env, PYTHONPATH: "agent" },
    }),
  );
}
test("WebCrypto and Python agree on P1363, HKDF, AES-GCM, device IDs and SAS", async ({
  page,
}) => {
  const fixture = bridge({ action: "fixtures" });
  await page.goto("/?app=1");
  const result = await page.evaluate(async (f) => {
    const module = await import(/* @vite-ignore */ "/src/lib/crypto.ts");
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      module.unb64(f.phone_pkcs8),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
    const publicKey = await crypto.subtle.importKey(
      "raw",
      module.unb64(f.phone_pub),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const identity = new module.Identity(
      { privateKey, publicKey },
      f.phone_pub,
      f.phone_id,
    );
    await module.verify(f.laptop_pub, f.signed);
    const session = new module.Session(
      identity,
      f.laptop_id,
      f.laptop_pub,
      "interop-test",
      module.unb64(f.keys),
    );
    const clear = await session.open(f.packet);
    let replay = false;
    try {
      await session.open(f.packet);
    } catch {
      replay = true;
    }
    const eph = await module.ephemeral();
    const hello = {
      ...f.hello,
      eph: module.b64(await crypto.subtle.exportKey("raw", eph.publicKey)),
    };
    const derived = module.b64(
      await module.derive(eph, f.accept.eph, hello, f.accept),
    );
    return {
      clear,
      replay,
      sas: await module.sas(f.phone_pub, f.laptop_pub, "ABC234"),
      id: await module.deviceId(f.phone_pub),
      signed: await identity.control("interop", f.laptop_id, {
        text: "हैलो from WebCrypto",
      }),
      packet: await session.seal({
        type: "cmd.request",
        text: "नमस्ते from browser",
      }),
      hello,
      accept: f.accept,
      derived,
    };
  }, fixture);
  expect(result.clear.text).toBe("हैलो from Python");
  expect(result.replay).toBeTruthy();
  expect(result.sas).toBe(fixture.sas);
  expect(result.id).toBe(fixture.phone_id);
  expect(bridge({ action: "check", ...result }).clear.text).toBe(
    "नमस्ते from browser",
  );
});
