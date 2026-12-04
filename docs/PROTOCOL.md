# JARVIS Link protocol v1

All routes use a single WebSocket `/ws` endpoint. Use WSS outside loopback. `/health` reports only readiness/protocol. Relay-origin control metadata is not treated as authorization.

## Identity and canonical encoding

Identity: ECDSA P-256. Public keys are Base64 of 65-byte uncompressed X9.62 points. Device ID: `ph_` or `lp_` plus the first ten lowercase Base32 characters of SHA-256(public point). Short IDs are routing/display hints, not substitutes for full public keys.

Canonical signing input is UTF-8 JSON with recursively sorted object keys, compact separators and unescaped Unicode. Signature input omits only `sig`. Signed control metadata uses integer timestamps. WebCrypto produces 64-byte IEEE P1363 `r||s`; Python explicitly converts to/from DER. Test fixture keys under `packages/protocol` and `scripts/crypto_bridge.py` are public deterministic test values, never operational keys.

## Registration

Relay sends `{type: "relay.challenge", challenge: RANDOM}`. Endpoint replies with signed `register`: v, type, from, to, id, ts, pub, role, name, challenge. Relay verifies challenge, signature, freshness and key-derived device ID. Concurrent registration of the same ID is refused. `relay.ready` completes registration. The endpoint sends signed `ping` controls every 15 seconds to keep its route active.

## Pairing

- Laptop signs `pair.open`. Relay allocates a 6-character random code from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, valid for 120 seconds.
- Phone signs `pair.join` with code. Relay permits five attempts per source IP in 120 seconds; valid join claims the code once. It forwards `pair.peer` and `pair.offer` metadata.
- Both calculate SHA-256(canonical JSON `{code, keys: SORTED_PUBLIC_KEYS}`), take first four bytes as unsigned big-endian integer modulo 10000, pad to four digits.
- Phone compares and signs `pair.approve` to laptop with code and approved=true. Laptop independently compares and requires literal local `MATCH`. It verifies phone signature and expiry.
- Only after BOTH approvals does the laptop persist trust and send signed `pair.accept`. Phone pins laptop key only after verifying accept and having locally approved. Code mismatch, expiry, identity substitution or one-sided approval cannot complete trust.

A false comparison retains a 1-in-10000 chance per compared malicious transcript; users must actually compare. Relay manipulation or wrong-code claims can cause denial of service. Restart `jarvis pair` for a fresh code.

## Forward-secret session

Phone sends signed `session.hello` with fresh id (session ID), 32-byte nonce and ephemeral ECDH P-256 public point. Laptop verifies a currently trusted key, timestamp and an in-memory 120-second replay cache. It responds with signed `session.accept`, referencing `sid=hello.id`, its nonce and ephemeral point. Phone requires its outstanding session ID and pinned laptop identity.

ECDH produces the shared secret. HKDF-SHA256 derives 64 bytes using:

- salt = SHA-256(canonical `{hello: HELLO_NONCE, accept: ACCEPT_NONCE, sid: HELLO_ID, phone: PHONE_ID, laptop: LAPTOP_ID}`)
- info = UTF-8 `jarvis-link/session/v1`
- first 32 bytes: phone → laptop AES-256-GCM
- last 32 bytes: laptop → phone AES-256-GCM

Ephemeral private keys are not persisted. A new session is negotiated on reconnection; the sequence counter starts over only with new session keys. Full ECDSA authentication is retained on every encrypted envelope.

## Encrypted envelope

See `packages/protocol/envelope.schema.json`. In addition to the brief's route header, `sid` explicitly binds a session. Header fields: v, id, from, to, sid, seq, ts, nonce. `nonce` is 12 random bytes in Base64. AES-GCM authenticates canonical header as associated data; ciphertext includes the 16-byte GCM tag. `sig` authenticates canonical `{...header, ct}`.

Receivers enforce pinned from/to/session, integer sequence greater than the last accepted sequence, ±60-second timestamp, valid signature, GCM tag and JSON object payload. Failed packets never advance the replay counter. Sender queues preserve sequence order. There is no automatic replay or offline command retry.

Payload types include `cmd.request`, `cmd.progress`, `cmd.transcript`, `cmd.confirm_required`, `cmd.confirm_response`, `cmd.result`, `cmd.cancel`, `panic`, `ping/pong`, `session.ready`, `event.notify`, `event.paused`, `audit.request/result`, `settings.request/result`, `memory.delete`, `conversation.clear`, `device.revoke/revoked`. These are encrypted, including audit and settings traffic.

Approval responses must come from the authenticated requesting device and reference the exact pending approval ID and task ID. Boolean true is required; silence, strings and stale approval IDs do not authorize action. Resume and expanded folder permissions have no remote protocol operation.


Application request IDs are also deduplicated persistently on the laptop for the most recent 10,000 accepted requests. Duplicate IDs receive a refusal directing the user to audit; they do not replay tool actions. Ciphertext sequence rejection remains independent of this application-level guard.

## Website pairing invitations (v2)

The agent can encode `site_url/#pair=BASE64URL_JSON` in its laptop QR. The fragment contains `{v:2, code, relay, laptop, expires_at}`; `laptop` is the expected public laptop ID. The phone parses and removes the fragment, shows the connection details for review, then connects/joins only after the user presses Connect laptop. It rejects expired/invalid links and mismatched peer IDs. No private keys or API keys are included. This convenience envelope does not alter relay code expiry, single-use semantics, signatures or mandatory bilateral SAS approval. The in-app scanner also accepts legacy v1 JSON codes.
