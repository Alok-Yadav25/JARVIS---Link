# Architecture

The phone is a React 18/Vite/TypeScript PWA using Zustand, Framer Motion, locally bundled fonts and a looping silent orb video with CSS motion. It sends text or bounded audio over encrypted WebSockets. Browser speech recognition uses en-IN/hi-IN (Hinglish selects en-IN), and speechSynthesis speaks answers. A Web Audio analyser drives the listening animation. The speaking animation is illustrative, not an acoustic analysis of synthesized audio. The root route presents an animated landing page. `?app=1` opens the assistant and `?app=1&page=history` opens session/audit history. QR scanning and settings load lazily. Reduced motion, text input, status announcements and keyboard-accessible approvals are supported.

The Python FastAPI relay accepts only outbound device connections. A one-use random challenge authenticates each socket registration with its advertised P-256 identity. Device IDs derive from public keys. Browsers must match an explicitly configured Origin; native agent connections omit Origin. Connections, messages and pairing guesses are bounded. The relay keeps connection routes and 120-second codes in RAM. The WebSocket routing layer has no command transcript or device session key. The same server now also hosts a logically separate authenticated `/api` service, which has its own account database and encrypted Groq vault. Cloud API requests are plaintext inside this trusted backend over HTTPS and are not end-to-end encrypted to Groq. Run exactly one relay process; multiple workers would partition routes.

The relay sees device identifiers, public keys, pairing metadata, names, times, ciphertext lengths and traffic patterns. “Zero knowledge” here means it cannot decrypt command payloads; it does not mean metadata privacy. It can deny service. On restart, clients reconnect with backoff and establish fresh ephemeral sessions. Persisted trust remains on endpoints.

The agent owns identity, trusted-phone keys, audit, explicit user facts, and the persistent panic flag. These live under `~/.jarvis-link` (override with `JARVIS_HOME`). `.env` contains the Groq key. Private identity and config files use owner-only modes where the OS supports them; use appropriate Windows user ACLs. Conversation context is bounded and kept in RAM, while explicit facts and audit records use SQLite/WAL.

## Command execution

1. Verify pinned trust, timestamp, signature, session binding and increasing sequence; decrypt.
2. Dispatch out-of-band panic, cancel and confirmation responses while tool tasks run independently.
3. Accept one active task per laptop, enforce command rate limits and a bounded time budget.
4. Normalize and match the **whole** utterance for fast routes. Compound/unknown requests fall through to Groq.
5. Groq classifies the request and runs function calling with generated Pydantic tool schemas. The executor, not the model, enforces at most six tool calls.
6. Strictly validate tool arguments. Reject absent/blocked tools. Resolve path scopes within each file tool.
7. Escalate risk after any untrusted read. Request approval bound to device, task and exact immutable tool arguments; expire after 60 seconds.
8. Recheck panic, revocation, trust expiry and daily budget after approval. Record and execute.
9. Stream progress, return typed cards and a short response. Keep bounded context so follow-ups can refer to results.

The entire model result is not trusted policy. Untrusted content is delimiter-escaped. Saved facts are also passed as untrusted data. The taint flag is sticky per phone conversation and can only be cleared by a direct authenticated UI operation that also erases that context.

## OS boundary

`os_adapter.py` exposes only fixed operations. It uses subprocess argument arrays for specific OS APIs; there is no `shell=True`, caller-specified executable, script or command-line execution tool. A locally configured app allowlist maps names to absolute paths and accepts no arguments. Plugins are explicit local code installations, not remotely supplied extensions; their Python code is trusted with the agent user's OS permissions.

Optional packages are imported only by tools needing them. Missing capabilities produce errors rather than pretend success. `jarvis run --tray` adds a tray; Ctrl+Alt+P uses pynput if available. Desktop permissions must be granted by the laptop owner.

## Limits and privacy

Message size: 2,000,000 bytes. Audio: 900 KB and approximately 30 seconds at the requested recording bitrate. Task time: default 90 seconds. Daily budget: 250 tool attempts per phone, reset at UTC midnight. Commands: 30/minute per phone. Relay frame limit: 120/minute per identity. Trusted-device expiry: optional, configured in days on the laptop.

The Groq service receives commands, bounded context and selected tool observations needed for planning. Vision explicitly sends a screenshot after approval. Whisper receives audio. E2E encryption protects the relay hop, not the deliberate laptop-to-Groq inference request. Browser speech recognition can also use a browser vendor's service.

The PWA service worker caches only same-origin static app resources. Identity keys and trust/prefs are in IndexedDB; commands/results remain in memory. Full local audit text and tool arguments are stored on the laptop. Do not give the agent access to sensitive directories unless intended; local audit export can itself be sensitive.


## Review hardening (v0.1.1)

Recent command IDs are persisted in SQLite (10,000 receipts), so an application retry cannot silently re-execute an accepted request after restart. This is bounded deduplication, not unlimited exactly-once delivery. Phone audit batches are bounded by UTF-8 bytes; local exports can contain more records. Audit rows retain valid JSON, and exceptionally large records include a preview and SHA-256 rather than broken serialized JSON.

PDF/DOCX parsing uses a spawned child process and bounded JSON-only IPC, not a background parser thread or unpickled results. Cancellation/deadline termination stops that parser process. Linux additionally applies CPU/address-space limits; Windows/macOS memory caps remain future work. The subprocess retains the agent user's OS privileges and is not a complete security sandbox.

The phone binds queued sends to the original session and does not replay commands on reconnect. Failed/interim recognition does not authorize a task. History excludes image/audio binary payloads, and planner text context is bounded; this is a character budget, not a guarantee of fitting every provider token quota. `jarvis doctor` diagnoses local setup without operating hardware or contacting cloud services.

## Hosted AI boundary

The one-origin Docker service serves the PWA and authenticated cloud routes. `cloud_store.py` supports PostgreSQL in hosted environments, SQLite only for loopback development. It stores scrypt password hashes, hashed opaque session tokens (7 days), AES-GCM-encrypted Groq keys bound to account IDs, and hashed revocable laptop AI tokens (30 days). The vault key is a server environment secret. HttpOnly/SameSite Strict cookies and exact Origin checking protect browser mutations. An expected account-ID header rejects stale tabs after another account signs in. Request bodies, context, output and provider use are bounded; validation and upstream errors never echo input secrets.

Cloud assistant history stays in a separate in-memory browser store, cleared on reload/account change/sign-out; laptop audit is never automatically uploaded. Cloud research explicitly enables Groq's built-in browser search; cloud chat has no laptop tools. A paired phone can send a scoped AI token over the E2E channel to the laptop, which accepts only the endpoint matching its native `site_url`. Groq-compatible proxy routes support bounded nonstreaming completions, model checks and recorded audio. The agent's executor retains all action approval enforcement.

## Laptop workspace protocol

Native settings/session messages advertise `workspace_version: 1`. Explicit workspace actions attach `{name, arguments}` as `action` on the existing encrypted `cmd.request`. The executor accepts a fixed built-in allowlist and routes every action through the same strict argument validation, trust/panic checks, approval enforcement, sandbox, audit and timeout used by model-selected tools. Malformed direct actions never trigger AI fallback. `settings.cloud.result` binds the setup result to a caller-supplied random request ID; the browser waits for the matching acknowledgement from the same selected device/session and attempts token rollback on failure. No token is included in the acknowledgement. Setup-profile JSON is public URL configuration only and cannot grant folders; importing it requires the laptop user to review the endpoint and choose local folders.

## Reply speech

`lib/speech.ts` owns a single browser speech-synthesis queue for cloud and laptop replies. It retains utterances, breaks speech into small bounded chunks, respects voice/language/rate preferences, tracks actual start/end/error callbacks, times out stalled playback, and uses a generation guard so cancelled callbacks cannot mutate the next reply. Text is always retained independently. Cloud speech checks the originating account and current route before automatic playback; old-account responses after sign-out are discarded. Local responses must match the active task/device before auto-speech. Microphone activation, new tasks, page/visibility changes and panic interrupt playback. Replay controls are shared by cloud chat, laptop chat and the file workspace. This uses browser/device synthesis rather than a paid TTS endpoint or always-listening service.

## Account usability and phone setup review

Credentials now accept email addresses or legacy usernames without a schema change; the existing username column remains the unique normalized login identity. Browser auth verifies the returned session via GET /api/account, guards stale refreshes with an epoch, and reports bounded network/API failures without exposing secrets. Canonical site metadata is public URL information used by setup-profile downloads. Local development allows localhost/127.0.0.1 aliases at the same scheme/port only; remote CSRF origin checks remain exact. Manual phone pairing reuses the existing abortable pairInvite connection path instead of requiring a separate relay-connect click. QR expiry, expected-device pinning and bilateral SAS approval are unchanged.

Credential forms consume FormData at submission so password-manager values are used even when the browser does not dispatch an input event. JSON API responses must be valid objects, with account identity and assistant-text fields checked before use. Transient account-refresh errors preserve the current user view with a visible retry notice; explicit session rejection still clears it. Speech-recognition startup failures are caught and cleaned up before returning to typed input. The direct console parses one verb plus one literal argument, preserving internal spaces and optional surrounding quotes without enabling shell syntax.
