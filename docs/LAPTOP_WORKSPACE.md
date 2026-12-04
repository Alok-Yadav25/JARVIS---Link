# Laptop workspace

Open Menu → **Laptop workspace** (`/?app=1&page=workspace`). This page combines deployed-site setup, file browsing, an optional AI connection and a built-in laptop command console. It works across phone, tablet and desktop layouts. Nothing has been deployed.

## One-time preparation

A local agent is necessary to reach the laptop's operating system. A hosted website cannot install/start that agent, grant folder access, or control an unrelated terminal by itself. Install the current agent from the supplied project package; owner installation instructions are in the main README. After installation:

1. Open the deployed website on the laptop. In Laptop workspace select **Download laptop setup**. The file contains version, canonical website origin, and relay URL only. It never contains a Groq key, account token, folder paths or file contents.
2. From the download folder run `jarvis setup --profile "jarvis-laptop-setup.json"`. Review the site/relay, confirm that you trust the website, and choose one to ten existing allowed folders locally. This imports the connection URLs, preserves other existing agent preferences, saves owner-only config, and immediately starts QR pairing. There is no Groq-key prompt. Use `--no-pair` to save only; later run `jarvis pair`.
3. Scan the QR and compare the four digits on both devices. Approve on the phone and enter `MATCH` on the laptop. Keep the agent awake/running; future sessions use `jarvis run`.
4. Groq is optional for the workspace. For AI tasks, sign in on the website, save the Groq key in Settings → AI connection, and choose **Configure laptop AI** in the workspace (or **Connect laptop AI** in Settings). The website sends a revocable AI token over the encrypted device channel and waits for a matching acknowledgement from the same laptop/session. Failure or disconnection attempts to revoke the issued token; it never claims success just because a message was sent. The agent accepts only the API endpoint matching its locally configured website origin/path.

The site does not supply a signed native installer or unattended agent startup. The site owner must distribute the project/agent, and users must install it and grant OS permissions once. Existing installations need the updated agent restarted to advertise workspace version 1; older agents are detected before direct actions are offered.

## Files without a Groq key

Select an allowed folder → **Browse folder**. Click a folder to enter it, use breadcrumb buttons to return, search by file name, or choose **Recent files**. Listing scans at most 500 entries and displays at most 100; current default is 30. Hidden/protected paths and symlinks stay blocked by the existing sandbox.

Choose **Read** for supported text/Markdown/CSV/JSON/log files, PDF or DOCX (existing size/parser limits apply), or click a file name for metadata. **Open on laptop** invokes the laptop's local document viewer; it does not transfer/download the file to the phone. Executables, shell scripts, unsafe links and unsupported documents stay blocked by existing native tools.

These actions make no Groq calls and travel over the encrypted device channel. They still use the native executor, local audit, task timeout, daily action budget, cancellation, exact approvals and panic. Reading untrusted content, including file names, taints the conversation; subsequent actions may require approval. Later natural-language AI follow-ups can include recent tool results in context and send them to Groq through the configured AI route. The website cannot expand allowed folders.

## Built-in console

This is a bounded command interface, not a general shell or remote installer. Supported commands are:

| Command | Result |
|---|---|
| `status` | Real laptop system status |
| `recent` | Recent files in allowed folders |
| `list PATH` | Browse an allowed folder |
| `read PATH` | Read a supported text file |
| `info PATH` | File/folder metadata |
| `open PATH` | Open a supported document on the laptop |
| `find NAME` | Search allowed file names |
| `calculate EXPRESSION` | Bounded arithmetic |
| `volume 0–100` / `brightness 0–100` | Existing laptop controls, platform support required |
| `pause` / `next` | Existing media controls |

Paths may be enclosed in matching single or double quotes; internal spaces are preserved. Commands still operate on literal arguments and do not invoke a shell. Console input is converted to typed actions. The agent validates the action against a fixed direct-action allowlist and the existing strict tool argument models. Unknown or malformed actions do not fall back to AI. Plugins, shell commands, installers, power commands and arbitrary Python/JavaScript are not exposed by this interface. Natural-language laptop requests remain available in Laptop controls with Groq configured, under existing approvals.

## Verification

Tests use disposable folders and a local agent. They cover setup import without an API-key prompt, decline/no-write behavior, rejecting credentials/folder grants in profiles, preserving existing preferences, direct actions without a model call, sandbox escapes, invalid code/calculations, exact approval binding, revocation, panic, AI setup rejection/acknowledgement and rollback. Browser tests exercise actual QR pairing → folder listing → approved text read → website key save → native AI setup confirmation → denied shutdown → panic/revoke. Groq HTTP traffic is mocked; no real Groq account or physical-device validation is claimed.
