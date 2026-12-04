import { lazy, Suspense, useState, useEffect, useRef } from "react";
import {
  X,
  ScanLine,
  Laptop,
  ShieldCheck,
  Check,
  Copy,
  Terminal,
  Radio,
} from "lucide-react";
import { useStore } from "../store";
import { link, safely, toast, validateRelay } from "../lib/link";
import { parsePairingInvite, type PairingInvite } from "../lib/pairingInvite";
const Scanner = lazy(() => import("./Scanner"));
export default function Pairing({
  close,
  initialInvite,
  initialError,
}: {
  close: () => void;
  initialInvite?: PairingInvite;
  initialError?: string;
}) {
  const pair = useStore((s) => s.pair);
  const error = useStore((s) => s.error);
  const relay = useStore((s) => s.prefs.relay);
  const relayOnline = useStore((s) => s.relayOnline);
  const [code, setCode] = useState(initialInvite?.code || "");
  const [scan, setScan] = useState(false);
  const [pairingLink, setPairingLink] = useState("");
  const [url, setUrl] = useState(initialInvite?.relay || relay);
  const [details, setDetails] = useState(initialInvite);
  const [connecting, setConnecting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!details?.expires_at) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [details]);
  useEffect(() => {
    if (initialError) useStore.setState({ error: initialError });
  }, [initialError]);
  const expired = !!details?.expires_at && details.expires_at * 1000 <= now;
  const connectLaptop = async () => {
    abort.current?.abort();
    abort.current = new AbortController();
    setConnecting(true);
    try {
      if (details) await link.pairInvite(details, abort.current.signal);
      else {
        const normalized = code.replace(/[\s-]/g, "").toUpperCase();
        if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(normalized))
          throw new Error(
            "Enter the six-character code shown by the laptop, for example K7R-4QM.",
          );
        await link.pairInvite(
          { v: 1, code: normalized, relay: validateRelay(url) },
          abort.current.signal,
        );
      }
    } catch (error) {
      if (!abort.current?.signal.aborted)
        useStore.setState({
          error: error instanceof Error ? error.message : "Connection failed.",
        });
    } finally {
      setConnecting(false);
    }
  };
  const useInvitation = (value: string) => {
    const data = parsePairingInvite(value.trim());
    if (data.site && new URL(data.site).origin !== location.origin)
      throw new Error(
        "Open the website URL shown on your laptop to use this QR.",
      );
    setDetails(data);
    setUrl(data.relay);
    setCode(data.code);
    setPairingLink("");
    useStore.setState({ error: "" });
  };
  const dismiss = () => {
    abort.current?.abort();
    useStore.setState({ pair: null, error: "" });
    close();
  };
  return (
    <div className="modal-backdrop">
      <section
        className="pairing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pair-title"
      >
        <button
          className="icon-button modal-close"
          aria-label="Close pairing"
          onClick={dismiss}
        >
          <X size={20} />
        </button>
        {pair?.stage === "success" ? (
          <>
            <div className="pair-success">
              <ShieldCheck size={44} />
            </div>
            <span className="eyebrow">PRIVATE LINE ESTABLISHED</span>
            <h2 id="pair-title">Meet your laptop.</h2>
            <p>
              {pair.name} is now trusted. Your commands are encrypted from here
              to there.
            </p>
            <button className="button primary full" onClick={dismiss}>
              Let’s get started
              <Check size={18} />
            </button>
          </>
        ) : pair?.stage === "compare" ? (
          <>
            <div className="pair-device">
              <Laptop size={32} />
            </div>
            <span className="eyebrow">VERIFY YOUR CONNECTION</span>
            <h2 id="pair-title">Do the numbers match?</h2>
            <p>
              Check the number in your laptop’s terminal. Both screens must show
              the same four digits.
            </p>
            <div className="sas-code">
              {pair.sas?.split("").map((c: string, i: number) => (
                <span key={i}>{c}</span>
              ))}
            </div>
            <p className="pair-device-name">
              Connecting to <strong>{pair.name}</strong>
            </p>
            <button
              className="button primary full"
              disabled={pair.approved}
              onClick={() => void safely(() => link.approvePair())}
            >
              {pair.approved ? "Waiting for laptop approval…" : "They match"}
              <ShieldCheck size={18} />
            </button>
            <button className="button ghost full" onClick={dismiss}>
              Cancel pairing
            </button>
            <small className="muted">
              On the laptop, type MATCH only after comparing.
            </small>
          </>
        ) : (
          <>
            <div className="pair-radar">
              <div />
              <div />
              <Laptop size={32} />
            </div>
            <span className="eyebrow">A NEW CONNECTION</span>
            <h2 id="pair-title">Bring your laptop closer.</h2>
            <p>
              Scan the QR shown by your laptop, or enter its six-character code.
              The website handles the connection; you compare the four digits.
            </p>
            <p className="pair-basic-note">
              Pairing and basic file access do not need an account or Groq key.
            </p>
            <div className="terminal-hint">
              <Terminal size={17} />
              <code>jarvis pair</code>
              <button
                className="icon-button"
                aria-label="Copy pairing command"
                onClick={() =>
                  void safely(() =>
                    navigator.clipboard.writeText("jarvis pair"),
                  )
                }
              >
                <Copy size={15} />
              </button>
            </div>
            {details && (
              <div className="invite-details">
                <strong>Ready to pair from your QR</strong>
                <p>
                  Review the relay below. No device is trusted until you compare
                  the numbers.
                </p>
                {details.laptop && <code>{details.laptop}</code>}
                <p role="status">
                  {expired
                    ? "Invitation expired. Run jarvis pair again."
                    : details.expires_at
                      ? `Expires in ${Math.max(0, Math.ceil(details.expires_at - now / 1000))}s`
                      : "Legacy QR · verify the numbers on both screens."}
                </p>
                <button
                  className="button ghost small"
                  onClick={() => {
                    setDetails(undefined);
                    setCode("");
                    useStore.setState({ error: "" });
                  }}
                >
                  Enter details manually
                </button>
              </div>
            )}
            <details className="pair-advanced">
              <summary>Connection settings (advanced)</summary>
              <label className="field-label" htmlFor="pair-relay">
                Relay WebSocket URL
              </label>
              <div className="inline-input">
                <input
                  id="pair-relay"
                  value={url}
                  readOnly={!!details}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="wss://your-relay.onrender.com/ws"
                />
                <button
                  className="button small"
                  onClick={() =>
                    void safely(async () => {
                      validateRelay(url);
                      useStore.getState().savePrefs({ relay: url });
                      await link.connect(url);
                      toast("Connecting to relay…");
                    })
                  }
                >
                  Connect
                </button>
              </div>
              <small className={`connection-note ${relayOnline ? "cyan" : ""}`}>
                <Radio size={12} />
                {relayOnline
                  ? "Relay connected"
                  : "The relay will connect automatically when you choose Connect laptop"}
              </small>
            </details>
            <label className="field-label" htmlFor="pair-code">
              Pairing code
            </label>
            <input
              id="pair-code"
              className="code-input"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              maxLength={8}
              placeholder="K7R-4QM"
              value={code}
              readOnly={!!details}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            {error && (
              <p role="alert" className="error-text">
                {error}
              </p>
            )}
            <button
              className="button primary full"
              disabled={pair?.stage === "searching" || connecting || expired}
              onClick={() => void connectLaptop()}
            >
              {connecting
                ? "Connecting securely…"
                : pair?.stage === "searching"
                  ? "Looking for your laptop…"
                  : "Connect laptop"}
              <Laptop size={18} />
            </button>
            <button
              className="button ghost full"
              onClick={() => setScan(!scan)}
            >
              <ScanLine size={18} />
              Scan QR code instead
            </button>
            {scan && (
              <Suspense fallback={<p>Opening camera…</p>}>
                <Scanner
                  onClose={() => setScan(false)}
                  onScan={(value) => {
                    setScan(false);
                    try {
                      useInvitation(value);
                    } catch (error) {
                      toast(
                        error instanceof Error
                          ? error.message
                          : "This is not a valid JARVIS pairing QR.",
                      );
                    }
                  }}
                />
              </Suspense>
            )}
            {!details && (
              <details className="pair-link-entry">
                <summary>Have a pairing link instead?</summary>
                <label className="field-label" htmlFor="paste-pairing-link">
                  Pairing link from laptop
                </label>
                <input
                  id="paste-pairing-link"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={pairingLink}
                  onChange={(e) => setPairingLink(e.target.value)}
                  placeholder="Paste the link shown on your laptop"
                />
                <button
                  className="button ghost full"
                  disabled={!pairingLink.trim()}
                  onClick={() => {
                    try {
                      useInvitation(pairingLink);
                    } catch (error) {
                      useStore.setState({
                        error:
                          error instanceof Error
                            ? error.message
                            : "Invalid pairing link.",
                      });
                    }
                  }}
                >
                  Use pairing link
                </button>
              </details>
            )}
            <div className="pair-security">
              <ShieldCheck size={15} />
              Your device identity keys stay private. Always compare the four
              digits.
            </div>
          </>
        )}
      </section>
    </div>
  );
}
