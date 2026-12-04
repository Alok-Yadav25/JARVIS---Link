import { validateRelay } from "./link";

export type PairingInvite = {
  v: number;
  code: string;
  relay: string;
  laptop?: string;
  expires_at?: number;
  site?: string;
};
export function parsePairingInvite(
  raw: string,
  now = Date.now(),
): PairingInvite {
  if (raw.length > 5000) throw new Error("Pairing invitation is too large.");
  let data: any;
  let site: string | undefined;
  if (raw.trim().startsWith("{")) data = JSON.parse(raw);
  else {
    const url = new URL(raw);
    if (
      url.username ||
      url.password ||
      !(
        url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      )
    )
      throw new Error("Use an HTTPS pairing website.");
    if (!url.hash.startsWith("#pair="))
      throw new Error("This is not a JARVIS pairing link.");
    const encoded = url.hash.slice(6);
    if (!/^[A-Za-z0-9_-]+$/.test(encoded))
      throw new Error("Invalid pairing link.");
    data = JSON.parse(
      new TextDecoder().decode(
        Uint8Array.from(
          atob(encoded.replace(/-/g, "+").replace(/_/g, "/")),
          (char) => char.charCodeAt(0),
        ),
      ),
    );
    site = url.origin + url.pathname;
  }
  if (
    !data ||
    ![1, 2].includes(data.v) ||
    typeof data.code !== "string" ||
    !/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(data.code) ||
    typeof data.relay !== "string"
  )
    throw new Error("This is not a valid JARVIS pairing QR.");
  const relay = validateRelay(data.relay);
  if (data.v === 2) {
    if (!Number.isInteger(data.expires_at) || data.expires_at * 1000 <= now)
      throw new Error(
        "This pairing invitation expired. Run jarvis pair again on your laptop.",
      );
    if (data.expires_at * 1000 > now + 180000)
      throw new Error(
        "Invalid invitation expiry. Check the clocks on both devices.",
      );
    if (
      typeof data.laptop !== "string" ||
      !/^lp_[a-z2-7]{10}$/.test(data.laptop)
    )
      throw new Error("Invalid laptop identity in QR.");
  }
  return {
    v: data.v,
    code: data.code,
    relay,
    laptop: data.v === 2 ? data.laptop : undefined,
    expires_at: data.v === 2 ? data.expires_at : undefined,
    site,
  };
}
export function consumePairingInvite(): {
  invite?: PairingInvite;
  error?: string;
} {
  if (!location.hash.startsWith("#pair=")) return {};
  try {
    return { invite: parsePairingInvite(location.href) };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Invalid pairing invitation.",
    };
  } finally {
    history.replaceState({}, "", location.pathname + "?app=1");
  }
}
