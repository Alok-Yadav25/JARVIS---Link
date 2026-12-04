
# JARVIS Link

**Your voice. Your laptop. Your rules.**

A responsive voice-and-text assistant that connects a phone or browser to a laptop through an encrypted device channel. Use the cloud assistant for writing, coding, study and research, or pair the Python agent to browse approved files and perform supported laptop tasks.

Made by **[Alok Yadav](https://github.com/Alok-Yadav25)** · [Repository](https://github.com/Alok-Yadav25/JARVIS---Link) · [MIT license](LICENSE)

![JARVIS Link landing page](docs/screenshots/landing-hero.png)<img width="443" height="806" alt="Screenshot 2026-12-04 at 9 58 47 PM" src="https://github.com/user-attachments/assets/bf5b3e26-3f97-4353-9212-35ebe0a47bce" />
<img width="1386" height="821" alt="Screenshot 2026-12-04 at 9 59 14 PM" src="https://github.com/user-attachments/assets/9573b91e-eb86-4031-a309-3513e972855d" />


> **Project status:** version 0.1.1; local implementation with automated checks. This repository has not been deployed. A running local agent is required for laptop access. Cloud accounts and AI require the backend; a static frontend alone cannot provide them.

## Contents

- [What it does](#what-it-does)
- [Tech stack](#tech-stack)
- [System architecture](#system-architecture)
- [Request workflow](#request-workflow)
- [Run locally](#run-locally)
- [Accounts and Groq setup](#accounts-and-groq-setup)
- [Connect a phone and laptop](#connect-a-phone-and-laptop)
- [Commands and tools](#commands-and-tools)
- [Pages and navigation](#pages-and-navigation)
- [Configuration and data](#configuration-and-data)
- [Security and privacy](#security-and-privacy)
- [Testing and validation](#testing-and-validation)
- [Repository structure](#repository-structure)
- [Hosting preparation](#hosting-preparation)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Contributing and documentation](#contributing-and-documentation)

## What it does

| Area              | Capabilities                                                                                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interface         | Animated orange/red landing page, molten orb, centered assistant dashboard, responsive phone/tablet/desktop layouts, dark/light themes and reduced-motion support |
| Cloud assistant   | Account-based chat, writing, coding, study and explicit web research using your own Groq key; no laptop required                                                  |
| Accounts          | Email or legacy username, password confirmation, cookie-based sign-in, password change, account deletion and encrypted saved Groq keys                            |
| Laptop connection | Expiring QR containing the website and pairing information; scan, paste an invitation or enter a code; approval on both devices                                   |
| Laptop workspace  | Allowed-folder browsing, supported document reading, file metadata, recent files and a bounded command console; basic actions need no Groq key                    |
| Laptop AI         | Natural-language planning with 40 typed tools, including document, file, web, system, media, note, reminder and productivity utilities                            |
| Voice             | Browser dictation where available; complete text responses plus browser/device speech, Read aloud/Stop, voice selection and speed                                 |
| History           | Search/filter current-session laptop commands, JSON export and access to persistent laptop audit; cloud conversation is separate and held in memory               |
| Controls          | Exact-action approvals, local folder restrictions, device revocation, cancellation, action limits and emergency stop                                              |
| Help              | Deployed-use guide, setup steps and searchable troubleshooting                                                                                                    |

[Desktop dashboard](docs/screenshots/responsive-desktop.png) · [Phone dashboard](docs/screenshots/responsive-phone.png) · [Account setup](docs/screenshots/account-desktop.png) · [Laptop workspace](docs/screenshots/workspace-desktop.png) · [Motion tour](docs/demo/landing-tour.webm)

Some screenshots and recordings contain explicit test fixtures or a labeled video-reference conversation. They illustrate layouts, not live provider calls or completed user tasks. The live app does not seed fake devices or command results.

## Tech stack

| Layer                   | Technology and purpose                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Frontend                | React 18, TypeScript, Vite 6, Zustand for state, Framer Motion, CSS/Tailwind tooling and Lucide icons              |
| Typography              | Self-hosted Manrope, Inter and JetBrains Mono                                                                      |
| Browser capabilities    | WebCrypto, IndexedDB, service worker/PWA manifest, camera QR scanning through ZXing, Web Speech APIs               |
| Backend and relay       | Python, FastAPI, Uvicorn, WebSockets, Pydantic and HTTPX                                                           |
| Native laptop agent     | Typer/Rich CLI, strict Pydantic tool schemas, OS adapters and optional tray/hotkey/desktop packages                |
| AI                      | Groq SDK and Groq-compatible backend proxy; model IDs configurable for routing, planning, transcription and vision |
| Encryption              | P-256 identities/key agreement, HKDF and AES-GCM through Python cryptography and browser WebCrypto                 |
| Persistence             | Laptop SQLite audit/trust/state; cloud PostgreSQL for hosting; private SQLite for loopback development             |
| Documents and utilities | pypdf, python-docx, psutil, qrcode/Pillow; optional web/desktop dependencies                                       |
| Verification            | pytest, pytest-asyncio, Playwright, axe-core, Ruff, Prettier and a synthetic multilingual routing corpus           |
| Hosting preparation     | Multi-stage Dockerfile, Render blueprint and GitHub Actions validation; no deployment workflow                     |

Dependencies are defined in [pyproject.toml](pyproject.toml), [constraints.txt](constraints.txt), [package.json](package.json), [apps/phone/package.json](apps/phone/package.json) and [package-lock.json](package-lock.json).

## System architecture

```mermaid
flowchart TB
    B["Phone / desktop browser\nReact PWA, voice and text"]
    subgraph Backend["One-origin FastAPI service"]
        API["/api\nAccounts, key vault, cloud AI"]
        R["/ws\nOpaque device relay and pairing"]
    end
    DB[("PostgreSQL\nAccounts, session hashes, encrypted keys")]
    G["Groq API"]
    A["Laptop Python agent\nTrust, planning, approvals, executor"]
    T["Allowlisted tools\nApproved folders and OS APIs"]
    S[("Local SQLite\nTrust, audit, persistent state")]

    B <-->|"HTTPS + HttpOnly session cookie"| API
    API <--> DB
    API <-->|"Inference using account's saved key"| G
    B <-->|"E2E ciphertext over WebSocket"| R
    R <-->|"Outbound device connection"| A
    A --> T
    A <--> S
    A <-->|"Optional scoped AI token"| API
    A -.->|"Optional direct local-key mode"| G
```

The backend serves three distinct roles: the frontend, authenticated cloud APIs and device-message routing. In local development, Vite serves the UI on port **5173** and proxies `/api` and `/ws` to FastAPI on **8000**. The Docker configuration serves them from one origin.

The `/ws` relay routes encrypted phone–laptop messages without the device session keys. It still sees connection and pairing metadata. Cloud `/api` requests are a different trust boundary: the backend decrypts saved provider keys and forwards prompts to Groq over HTTPS. Cloud AI is not end-to-end encrypted from the browser through the backend to Groq.

The website cannot grant itself laptop folder access. The installed agent owns local permissions, validates tool arguments and enforces approvals. Website-configured laptop AI uses a revocable token delivered through the encrypted device channel; the agent's configured website must match the token endpoint.

See [architecture details](docs/ARCHITECTURE.md), [wire protocol](docs/PROTOCOL.md) and [threat model](docs/THREAT_MODEL.md).

## Request workflow

```mermaid
flowchart TD
    I["User types or dictates a request"] --> M{"Selected mode"}
    M -->|Cloud assistant| C["Verify account session and saved AI connection"]
    C --> G["Backend calls Groq"]
    G --> O["Display full text; speak when enabled"]
    M -->|Laptop controls / workspace| P["Require an online, trusted paired agent"]
    P --> E["Encrypt request and route through relay"]
    E --> V["Agent verifies identity, session and request"]
    V --> D{"Request type"}
    D -->|Built-in workspace action| X["Strict typed tool validation"]
    D -->|Natural language| F["Deterministic fast route or Groq planning"]
    F --> X
    X --> K["Folder, trust, panic, rate and approval checks"]
    K --> T["Execute allowed tool and record local audit"]
    T --> R["Return encrypted progress and result"]
    R --> O
```

1. Pairing creates a trusted device relationship after both devices approve the same four-digit comparison.
2. Simple laptop requests can follow deterministic English/Hindi/Hinglish routes without AI. Complex requests use the configured Groq connection.
3. Workspace commands map directly to fixed typed actions. They never invoke an arbitrary shell.
4. Sensitive actions require approval for the exact arguments. Reading untrusted content makes subsequent tool calls require approval until the conversation context is cleared.
5. Replies retain complete text. Speech uses available browser/device voices and can be muted or stopped; browser support varies.
6. Laptop command history remains in memory in the browser, with persistent audit on the agent. Cloud chat history clears on reload or sign-out.

## Run locally

### Prerequisites

- **Git**
- **Node.js 22+** with npm
- **Python 3.11 or 3.12**; these are the tested versions
- A browser with WebCrypto; Chromium is used by the automated browser suite
- Optional: a Groq API key for AI features, desktop dependencies for hardware controls

The project was verified on macOS ARM64. Windows is an intended agent platform, but physical Windows hardware behavior has not been verified. Linux desktop features depend on the graphical session and optional packages.

### 1. Clone

```bash
git clone https://github.com/Alok-Yadav25/JARVIS---Link.git jarvis-link
cd jarvis-link
```

### 2. Install dependencies

**macOS / Linux**

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade 'pip>=26.2'
.venv/bin/python -m pip install -e '.[dev,web]' -c constraints.txt
npm ci
```

**Windows PowerShell**

```powershell
py -3.11 -m venv .venv
.venv\Scripts\python -m pip install --upgrade 'pip>=26.2'
.venv\Scripts\python -m pip install -e '.[dev,web]' -c constraints.txt
npm ci
```

Optional desktop integration includes media keys, clipboard, capture, tray and global hotkey support:

```bash
# macOS/Linux; use .venv\Scripts\python on Windows
.venv/bin/python -m pip install -e '.[desktop]' -c constraints.txt
```

Some desktop libraries need OS-specific dependencies or permissions. macOS may require Accessibility and Screen Recording permission. Optional agent website inspection uses Python Playwright; install its browser separately with the virtual environment's `python -m playwright install chromium`.

### 3. Start the UI and backend

**macOS / Linux**

```bash
.venv/bin/python scripts/dev.py
```

**Windows PowerShell**

```powershell
.venv\Scripts\python scripts/dev.py
```

| Service                | Address                                   |
| ---------------------- | ----------------------------------------- |
| Landing page           | http://127.0.0.1:5173/                    |
| Assistant dashboard    | http://127.0.0.1:5173/?app=1              |
| Account and connection | http://127.0.0.1:5173/?app=1&page=account |
| Backend health         | http://127.0.0.1:8000/health              |
| Local device relay     | `ws://127.0.0.1:8000/ws`                  |

The script starts the UI and backend together and creates an owner-only `.local-cloud/` directory for the development account database and vault key. No manual backend secrets are needed for this loopback preview. Keep its vault key if you want existing saved AI keys to remain readable. Do not commit this directory.

`npm run dev` starts **only the frontend**; use `scripts/dev.py` for working accounts and pairing. Press **Ctrl+C** in the script terminal to stop both services. Starting the preview does not start a laptop agent or execute computer actions.

### 4. Start an optional laptop agent

In a second terminal, activate the environment:

```bash
# macOS / Linux
source .venv/bin/activate
```

```powershell
# Windows PowerShell
.venv\Scripts\Activate.ps1
```

Then initialize and pair:

```bash
jarvis init
jarvis doctor
jarvis pair
```

For a same-computer preview, use `http://127.0.0.1:5173` for the website and `ws://127.0.0.1:8000/ws` for the relay. Choose specific allowed folders. The Groq-key prompt in `jarvis init` is optional; leave it blank to use basic commands or configure AI through the website later.

`jarvis pair` opens a QR page and keeps the agent running. You can pair a browser on the same computer to test locally. After initial pairing, use `jarvis run`, or `jarvis run --tray` when optional desktop support is available.

## Accounts and Groq setup

1. Open **Menu → Account & AI** or the account page listed above.
2. Choose **Create account**. Enter your own email or username and a unique **12–128 character** password, then confirm it.
3. Example format: `alok@example.com` and `MyJarvis!2026`. These are illustrative values, **not a pre-created account**. Use your own credentials.
4. On later visits choose **Sign in** with the same identity and password. Email/username matching is case-insensitive. Email verification and password recovery are not implemented.
5. In **Settings → AI connection**, enter your key from [Groq Console](https://console.groq.com/keys), choose a supported model and select **Validate & save key**.
6. Open **Cloud assistant** for chat, writing, coding, study or explicit research. No laptop is required.
7. For laptop AI, pair the agent first, then choose **Connect laptop AI** in Settings or **Configure laptop AI** in Laptop workspace. Keep the selected agent connected until it acknowledges setup.

The saved Groq key is encrypted by the backend and is not returned to the browser. A paired agent receives a revocable 30-day AI token instead of the provider key. Website AI setup therefore needs no terminal API-key configuration.

An optional direct agent mode is also available:

```bash
jarvis groq configure
jarvis groq check
```

This stores a key in the agent's private local `.env`; restart the agent afterward. Model names are configurable and may change or be unavailable to a particular account. No live Groq key was used for the recorded automated validation. See [Groq guide](docs/GROQ.md).

## Connect a phone and laptop

**A real phone needs a reachable HTTPS website and WSS relay.** `127.0.0.1` or `localhost` on the phone points to the phone itself. The loopback preview above is for the computer running it; simply replacing localhost with a LAN HTTP address does not provide the secure context needed for microphone/WebCrypto features.

Once a reachable HTTPS/WSS installation is available:

1. Open the website on the laptop → **Laptop workspace → Download laptop setup**.
2. With the agent installed, activate its environment and run:

   ```bash
   jarvis setup --profile "/path/to/jarvis-laptop-setup.json"
   ```

   On Windows, use the downloaded file's Windows path. Review the website/relay, confirm trust and choose allowed folders locally. The profile contains public connection URLs only; it does not contain credentials or grant file access. This setup path has no Groq-key prompt and starts QR pairing.

3. Scan the laptop QR with the phone camera. It includes the website, relay and expiring pairing information. Alternatively, open **Pair a device** and scan, paste the invitation or enter its six-character code.
4. Tap **Connect laptop**, compare the four digits on both devices, approve on the phone and enter `MATCH` on the laptop. Both approvals are required.
5. Keep the laptop awake with the agent running. Use `jarvis run` on later sessions.
6. For cloud AI on the phone, sign in to the same JARVIS account. Basic laptop file actions need pairing but do not require an account or Groq key.

Pairing invitations expire after **120 seconds**. Generate a fresh QR if necessary. Device pairing and laptop AI authorization are separate: revoke pairing in Devices/CLI and revoke AI tokens in Settings.

[Pairing details](docs/PAIRING.md) · [Laptop setup and workspace](docs/LAPTOP_WORKSPACE.md) · [Hosting guide](docs/DEPLOY.md)

## Commands and tools

Try these in **Laptop controls** after pairing:

- “System status”, “battery kitni hai”, “बैटरी कितनी है”
- “Show recent files”, “find files physics”, “फाइल खोजो नोट्स”
- “Volume up”, “volume set karo 50”, “pause music”, “next song”
- “Lock laptop”, “read clipboard”, “screenshot” — availability and approvals depend on the action and OS
- More complex tasks such as supported document summaries or multi-step requests use Groq

The **Laptop workspace console** accepts a bounded set of commands:

| Command                             | Purpose                                                       |
| ----------------------------------- | ------------------------------------------------------------- |
| `status` / `recent`                 | Laptop status / recent allowed files                          |
| `list PATH` / `info PATH`           | Folder listing / metadata                                     |
| `read PATH` / `open PATH`           | Read supported text / open a supported document on the laptop |
| `find NAME`                         | Search allowed file names                                     |
| `calculate EXPRESSION`              | Bounded arithmetic                                            |
| `volume 0–100` / `brightness 0–100` | Supported hardware controls                                   |
| `pause` / `next`                    | Media controls                                                |

Paths accept matching single or double quotes, preserving internal spaces. For example: `read "/Users/me/Documents/project notes.txt"`. Paths must remain inside the agent's allowed folders. The console does not execute shell commands, install software or expose arbitrary Python/JavaScript.

Useful agent commands:

| Command                                       | Purpose                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| `jarvis --help`                               | CLI help                                                                              |
| `jarvis init`                                 | Configure the local agent                                                             |
| `jarvis setup --profile FILE`                 | Import public website URLs and choose local folders                                   |
| `jarvis doctor`                               | Diagnose configuration/dependencies without contacting services or operating hardware |
| `jarvis pair` / `jarvis run`                  | Pair, or start a previously configured agent                                          |
| `jarvis tools`                                | List all 40 registered tools                                                          |
| `jarvis devices` / `jarvis revoke PHONE_ID`   | Review/revoke trusted phones                                                          |
| `jarvis panic` / `jarvis resume`              | Stop actions / resume locally                                                         |
| `jarvis audit --output audit.json`            | Export recent persistent laptop audit events                                          |
| `jarvis groq configure` / `jarvis groq check` | Optional direct-key configuration/model check                                         |

## Pages and navigation

| Route                    | Page                                                                            |
| ------------------------ | ------------------------------------------------------------------------------- |
| `/`                      | Animated landing page                                                           |
| `/?app=1`                | Centered laptop assistant dashboard                                             |
| `/?app=1&page=cloud`     | Cloud assistant                                                                 |
| `/?app=1&page=account`   | Account and connection guide                                                    |
| `/?app=1&page=workspace` | Laptop setup, files and console                                                 |
| `/?app=1&page=history`   | Laptop session history and audit access                                         |
| `/?app=1&page=devices`   | Paired devices                                                                  |
| `/?app=1&page=settings`  | Theme, speech, connection and AI settings                                       |
| `/?app=1&page=help`      | Deployed-use help and troubleshooting                                           |
| `/?showcase=1`           | Labeled visual reconstruction of the supplied reference video; no live commands |

## Configuration and data

| Location / setting        | Purpose                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `config.example.yaml`     | Agent configuration reference; not a real user's private config                    |
| `~/.jarvis-link/`         | Default agent identity, configuration, trust, audit and state                      |
| `JARVIS_HOME`             | Optional override for the private agent directory                                  |
| `.local-cloud/`           | Loopback development account database and vault key, generated by `scripts/dev.py` |
| `apps/relay/.env.example` | Backend hosting variables, with placeholders only                                  |
| `apps/phone/.env.example` | Optional public relay override; never put provider keys in frontend variables      |
| Browser IndexedDB         | Device identity, trust and preferences                                             |
| Browser memory            | Current command results and cloud conversation; these are not durable chat storage |

For hosting, the owner configures these backend settings once:

| Variable             | Purpose                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`    | Exact canonical HTTPS website origin                                   |
| `ALLOWED_ORIGINS`    | Explicit allowed browser WebSocket origins                             |
| `CLOUD_DATABASE_URL` | Private PostgreSQL connection string using the provider's TLS settings |
| `CLOUD_VAULT_KEY`    | Stable URL-safe base64 32-byte key for saved Groq-key encryption       |
| `PHONE_DIST`         | Built frontend directory; `/app/phone` in Docker                       |
| `MAX_CONNECTIONS`    | Relay connection cap; configured as `200` in the supplied blueprint    |

Keep a secure backup of the database **and** vault key. Changing or losing the vault key makes existing encrypted provider keys unreadable. Never commit `.env`, private keys, databases, account exports or agent state. [Deployment documentation](docs/DEPLOY.md) describes hosted configuration in detail.

## Security and privacy

- **Device channel:** pinned identities, signed messages, fresh sessions, AES-GCM encryption, sequence checks and bounded replay receipts.
- **Pairing:** short-lived invitations, expected laptop identity checks and mandatory bilateral numeric comparison.
- **Execution:** typed allowlisted tools; folder scope enforcement; protected paths; exact-action approval; task deadlines, action limits and audit.
- **Untrusted reads:** file/web content cannot grant permission. A sticky taint flag requires approval for later tools until the conversation context is cleared.
- **Emergency stop:** the website sends encrypted panic; `jarvis panic` is the local terminal fallback. Optional tray/hotkey support depends on the OS. Resume is local.
- **Accounts:** scrypt password hashes, hashed opaque 7-day sessions, HttpOnly/SameSite Strict cookies and Secure cookies on HTTPS. Saved provider keys use per-account authenticated encryption.
- **AI boundary:** cloud requests and relevant AI tool observations reach the backend/provider. Vision and audio features may send approved screenshots or recorded audio. Browser recognition may use the browser vendor's service.
- **Storage:** the service worker caches application shell assets, not commands, account APIs or conversations. Full laptop audit can contain sensitive text and arguments.

Panic prevents subsequent work and cancels pending tasks; it cannot undo a completed action or forcibly interrupt every already-running OS call. These controls are not a substitute for an independent security audit or an OS-level privilege sandbox. Use a normal user account and limited folders. See [SECURITY.md](SECURITY.md) and [threat model](docs/THREAT_MODEL.md).

## Testing and validation

Activate the Python environment before these commands:

```bash
python -m pytest -q
python eval/run_eval.py
ruff check agent apps tests scripts eval
ruff format --check agent apps tests scripts eval
npm run typecheck
npm run build
```

Run browser checks from **macOS/Linux or WSL**, where the supplied Playwright server commands use POSIX paths:

```bash
npx playwright install chromium
npm run test:e2e
```

The browser suite starts disposable test services on ports **5174** and **8001**. It uses temporary account/agent data and mocked Groq transport, including a real loopback encrypted pairing/file-read/approval/panic flow. Windows PowerShell can run the app and Python suite; its browser test server configuration currently requires a POSIX environment.

Latest recorded validation on **27 November 2026**, macOS ARM64 / Python 3.12 / Chromium:

| Check                                       | Recorded result                                     |
| ------------------------------------------- | --------------------------------------------------- |
| Python unit, security and integration tests | **116 passed**                                      |
| Full Chromium E2E suite                     | **99 passed**                                       |
| TypeScript and production frontend build    | Passed                                              |
| Python lint/format and frontend formatting  | Passed                                              |
| Responsive layouts                          | Eight emulated viewports, 320×568 through 1920×1080 |
| Synthetic deterministic routing corpus      | 120 cases: 40 English, 40 Hindi, 40 Hinglish        |

These are prior local results, not a claim that hosted CI or real hardware was verified. The backend was unchanged during the final frontend follow-up. The synthetic routing corpus is not a speech-accuracy or real-world generalization benchmark. Real Groq calls, physical phone microphones/cameras, cross-network operation, hosted PostgreSQL and Docker execution remain unverified. See [validation.json](docs/validation.json), [implementation status](docs/STATUS.md) and [eval/results.json](eval/results.json).

GitHub Actions defines Python checks on Linux/Windows, a Chromium job on Linux and dependency audits. A separate manually triggered workflow builds the native agent; generated executables are not signed. No workflow deploys the website.

## Repository structure

```text
jarvis-link/
├── agent/
│   ├── jarvis/              # CLI, identities, pairing, planner, executor, tools
│   └── plugins/             # Example locally installed plugins
├── apps/
│   ├── phone/               # React/TypeScript PWA and static assets
│   └── relay/               # FastAPI relay, account API and encrypted key vault
├── packages/protocol/       # Envelope schema and crypto test vectors
├── tests/
│   ├── unit/                # Router, tools, setup, crypto and planner tests
│   ├── security/            # Trust, sandbox, documents, network and cloud tests
│   ├── integration/         # Encrypted WebSocket integration
│   └── e2e/                 # Browser flows, accessibility, speech and layouts
├── eval/                    # Multilingual synthetic routing evaluation
├── scripts/                 # Local runner, disposable test stack, build helpers
├── docs/                    # Architecture, setup, threat model and evidence
├── .github/workflows/       # Validation and manual native packaging
├── Dockerfile               # Frontend build + single-origin backend image
├── render.yaml              # Manual hosting blueprint; auto-deploy disabled
├── config.example.yaml      # Public example agent configuration
├── pyproject.toml           # Python project/dependency declarations
├── constraints.txt          # Reproducible Python dependency constraints
└── package-lock.json        # npm lockfile
```

## Hosting preparation

The repository includes a Dockerfile and a Render blueprint for a single-origin web service, backed by an externally configured durable PostgreSQL database. They are configuration files only. Pushing the project to GitHub does not deploy it.

Use **one worker and one instance**: device routing, pairing state and application rate limits are in memory. Hosted account data belongs in PostgreSQL; the backend rejects hosted SQLite to avoid silently losing accounts on ephemeral disks. Static-only hosting cannot supply the account/key APIs.

The project is prepared for a small free-tier installation, subject to current provider availability, sleep behavior, quotas and terms. Free hosting does not guarantee uptime or unlimited Groq usage. Recheck provider terms before provisioning anything. [Hosting guide](docs/DEPLOY.md) contains owner setup, secret handling and the user onboarding flow. No cloud resources or deployment are created by these instructions.

## Troubleshooting

| Symptom                              | What to check                                                                                                                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account creation/sign-in fails       | Start `scripts/dev.py`, use a unique email/username and a 12–128 character password; allow site cookies and inspect the displayed field/retry message. The example credentials are not a shared account. |
| “Account backend is not connected”   | A static-only frontend cannot provide accounts. Start the local backend or configure the full hosted service and same-origin `/api`.                                                                     |
| A service is temporarily unavailable | Retry after it responds. The current signed-in view is retained during transient failures; actual session rejection still clears it.                                                                     |
| The phone cannot open the local URL  | Phone localhost points to itself. Use a reachable HTTPS/WSS installation; the loopback development script is computer-local.                                                                             |
| QR expired or pairing failed         | Generate a new invitation, keep the agent running, confirm the relay endpoint and approve matching numbers on both devices.                                                                              |
| Laptop is offline                    | Keep `jarvis run`/`jarvis pair` running, keep the laptop awake and check the configured relay. Offline commands are refused rather than replayed later.                                                  |
| Files are inaccessible               | Select an allowed folder locally and check OS permissions. The website cannot expand folder access; protected paths/symlinks remain blocked.                                                             |
| Laptop AI setup not confirmed        | Save/validate the website key, use the current agent, match its website origin and wait for acknowledgement from the selected online laptop.                                                             |
| Groq/model error                     | Check the key, account model access and quota; select an available model. Direct local-key mode can use `jarvis groq check`.                                                                             |
| Microphone unavailable               | Grant permission on HTTPS/loopback and use a supported browser. Typed input remains available.                                                                                                           |
| No spoken reply                      | Enable Voice on, select an installed voice, try Read aloud and check browser/device audio restrictions.                                                                                                  |
| Hardware/tray feature unavailable    | Install optional desktop dependencies, grant OS permissions and run `jarvis doctor`.                                                                                                                     |
| Port 5173/8000 is occupied           | Stop the earlier local preview or conflicting service before starting the development script.                                                                                                            |
| Need to stop remote actions          | Use Emergency stop or local `jarvis panic`; resume only from the laptop.                                                                                                                                 |

## Limitations

- No email delivery, email verification or password recovery; save account credentials securely.
- No signed native installer or unattended setup. Users install the agent and choose folders locally once.
- No arbitrary remote terminal, shell execution, interactive website login/checkout, file transfer, offline action queue, OCR, Spotify integration, routines or nearby discovery.
- PDF reads are bounded to 12 pages per call (or a selected page), 20 MB and limited extracted text. Scanned PDFs need OCR, which is not implemented. Document parsing has subprocess/deadline limits, not complete OS isolation.
- Desktop media, volume, brightness, capture, tray and hotkeys depend on OS support and permissions; browser voices/dictation vary by device.
- Cloud conversations are transient. The current History page is not durable cloud chat storage.
- The relay is single-process; host restarts require reconnecting. Public multi-instance operation needs shared state/rate limiting and further abuse controls.
- Live provider quality, physical devices, Docker runtime and hosted database integration have not been verified here. This is not an independently audited production release.

## Contributing and documentation

For a change, create a branch, keep private data out of source control, run the relevant checks and describe user-visible behavior and validation in the pull request. Review the approval/sandbox boundaries before changing tools. Locally installed plugins are trusted Python code; see the SDK before enabling them.

| Document                                                     | Details                                    |
| ------------------------------------------------------------ | ------------------------------------------ |
| [Architecture](docs/ARCHITECTURE.md)                         | Components, execution and trust boundaries |
| [Protocol](docs/PROTOCOL.md)                                 | Device messages and encryption             |
| [Pairing](docs/PAIRING.md)                                   | QR and device trust                        |
| [Laptop workspace](docs/LAPTOP_WORKSPACE.md)                 | Guided setup, files and fixed commands     |
| [Groq](docs/GROQ.md)                                         | AI capabilities, setup and speech          |
| [Account/phone review](docs/ACCOUNT_AND_PHONE_REVIEW.md)     | Sign-in fixes and easier connection        |
| [Hosting](docs/DEPLOY.md)                                    | Owner deployment configuration             |
| [Threat model](docs/THREAT_MODEL.md)                         | Risks, protections and limits              |
| [Plugin SDK](docs/PLUGINS.md)                                | Local extensions                           |
| [Status](docs/STATUS.md)                                     | Implementation and validation history      |
| [Review recommendations](docs/REVIEW_AND_RECOMMENDATIONS.md) | Follow-up work and recommendations         |

Licensed under the [MIT License](LICENSE). Made by **[Alok Yadav](https://github.com/Alok-Yadav25)**.
