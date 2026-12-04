# Groq: website setup and laptop AI

Open the deployed site → Menu → **Account & AI** (or Settings → AI connection). Create an email-or-username/password account, enter your Groq API key, choose a model and press **Validate & save key**. Validation calls Groq's models endpoint; a saved status means model access was verified at that time, not that all future requests will succeed. Keys are encrypted with AES-256-GCM using a backend-only vault key and per-account authenticated context. Only encrypted keys and password/session/token hashes are stored. No API key is placed in browser storage or a frontend environment variable.

**Cloud assistant** handles chat, writing, coding explanations, planning and research without a laptop. Web research uses Groq's built-in `browser_search` with GPT OSS; chat/writing do not enable search. Context is bounded to five prior exchanges, with server limits of 24,000 context characters and 8,000 characters per prompt. Responses allow up to 3,072 completion tokens. Conversation content is transient on the backend and in the current browser tab. The backend and Groq necessarily process cloud requests; this is separate from the opaque encrypted laptop relay.

Pair your laptop, then choose **Connect laptop AI**. The website issues a revocable 30-day token for the Groq proxy and sends it through the encrypted device channel. The agent accepts only the endpoint matching its natively configured `site_url`, stores the token in owner-only `cloud-ai.json`, and switches immediately without a restart. The current website waits for a matching native acknowledgement before reporting setup success; failed setup attempts revoke the newly issued token when the account/session is still available. It can then call the Groq-compatible completions, models and audio transcription endpoints with that token. The token does not grant laptop-control authority or expose the Groq key. Treat it as a secret: anyone possessing it can consume your AI quota until expiry/revocation. Reconnect in Settings after expiry. Replacing a saved key automatically applies to existing tokens; removing it revokes all tokens.

The cloud backend rate-limits each account to 15 AI/provider requests per minute and 250 per rolling 24 hours, shared with laptop AI. These process-local limits reset after backend restart; Groq enforces its own quotas. Cloud cancellation aborts the upstream HTTP request when possible; already processed usage may still be charged. No automatic provider retries occur in the cloud backend. Laptop planner retries remain bounded as before.

The optional direct-key laptop mode remains for existing installs: `jarvis groq configure`, `jarvis groq check`, then restart the agent. To return to that mode, choose **Disconnect laptop AI** in Settings. It removes the scoped token and immediately returns to the direct laptop key if configured. A configured cloud token takes precedence over a direct laptop key. The deployed website's normal flow needs no terminal API-key entry.

Technical references: [Groq security guidance](https://console.groq.com/docs/production-readiness/security-onboarding), [browser search](https://console.groq.com/docs/tool-use/built-in-tools/browser-search). See [DEPLOY.md](DEPLOY.md) for hosting-owner configuration; end-user Help covers deployed usage only.

## What you can ask

| Area | Examples | How it works |
|---|---|---|
| Writing and study | Draft an email, rewrite notes, translate, explain a concept, make a study plan | Groq generates text; sending an email remains a user action in the mail app |
| Research | Search and compare sources, summarize a web page, collect links | Existing local web tools; internet and optional web packages required |
| Documents | Find and summarize a PDF, inspect a text file, follow up on a search result | Existing sandboxed tools; the planner now receives safe file/link metadata for follow-up steps |
| CSV data | Summarize column counts, missing values, numeric minimum/maximum/mean | New `analyze_csv`; up to 2 MB, 5000 rows and 40 columns; formulas never execute |
| Calculation | Calculate `(20 + 5) * 4`, convert km to miles or MiB to GiB | New `calculate` and `convert_units`; bounded arithmetic, no code execution or currency conversion |
| Files | List a folder, inspect file metadata, create a new folder | New `list_folder`, `file_info`, `create_folder`; restricted to allowed roots, no overwrite |
| Productivity | Count words, create notes, set reminders, draft a daily checklist | New `text_statistics` plus existing note/reminder tools; reminders require a running agent |
| Current laptop controls | Status, media, volume, brightness, screen, clipboard and approved power actions | Existing tools and permissions remain in effect |

There are **40 typed built-in tools**: the original 33 plus seven new bounded utilities. Task ideas on the home screen and Settings prefill a draft; they never execute automatically.

The planner can combine tools sequentially, for example calculate a value and save it as a note. It retains the six-step cap, task timeout, per-device daily action budget, cancellation, sandbox, exact approvals, sticky untrusted-content handling, and panic. It does not provide arbitrary shell access, parallel background execution, autonomous trading, automatic email sending or unlimited automation.

## Models and response length

Defaults remain `openai/gpt-oss-120b` for planning, `openai/gpt-oss-20b` for routing/fallback, `whisper-large-v3-turbo` for speech and `qwen/qwen3.8-27b` for vision. They were checked against [Groq’s models](https://console.groq.com/docs/models), [local tool calling](https://console.groq.com/docs/tool-use/local-tool-calling), and [vision documentation](https://console.groq.com/docs/vision) on 26 November 2026. Vision is listed as a preview model; availability and quotas depend on your account and can change. Sequential local tool calling keeps execution inside the existing approval executor.

Writing and summaries now allow detailed responses. `max_completion_tokens` defaults to 3072 and accepts 512–8192 in the local config. The website reads full replies in short speech segments instead of using the legacy 600-character spoken preview. Text remains complete. The model’s context is bounded; split very long requests into follow-ups. No additional service plan or paid hosting was enabled.

## Verification

Tests cover hidden key setup, preserving existing environment entries, file permissions, missing credentials, models-endpoint checking with a mock client, new tool limits, unsafe calculator inputs, secret-path rejection, CSV bounds, multi-tool execution, tool metadata forwarding without images, truthful offline status and draft-only suggestions. The full existing crypto, approval and browser suites also pass. Live Groq calls, real Windows hardware and physical phone testing still require your environment.

## Basic laptop access needs no Groq

The Laptop workspace file browser and built-in console send explicit typed actions through the existing executor. Listing allowed folders, reading supported documents, opening documents on the laptop, file metadata, bounded calculations and supported media controls make no model calls. AI summaries and natural-language planning still use Groq. No terminal API-key setup is necessary in the website flow. See [workspace setup and limits](LAPTOP_WORKSPACE.md).

## Spoken and text replies

Cloud and laptop answers now appear in text and automatically play through the browser's speech synthesis when **Speak responses** is enabled (default on). Use Voice on/off in cloud/laptop chat, Read aloud to replay a response, or Stop reading to interrupt it. Settings provides a voice picker, speaking speed and Test speaking voice. These controls use device/browser voices and make no extra Groq inference or TTS API request. Some browser voices may use online processing; voice availability and quality vary by device. This does not copy Siri's or Gemini's proprietary voices.

Long replies are segmented for playback rather than truncated to a 600-character preview. Speech removes Markdown markers, refers to code blocks in the text, and reads link labels instead of raw URLs; the original text is unchanged. Hindi text prefers an available Hindi voice unless a specific user-selected voice takes precedence. The speaking indicator follows actual synthesis start/end events; it is illustrative animation, not measured speaker amplitude. New requests, microphone activation, navigation, hidden/background tabs, sign-out and panic stop the relevant playback. Stale callbacks cannot restart or stop a newer reply. If a browser blocks audio or lacks speech support, a text notice explains Read aloud/manual playback or the text fallback. No background microphone or always-listening loop was added.

Automated tests use mocked speech/recognition APIs and verify playback logic, cancellation, preferences, long replies, language selection, blocked-audio recovery, account boundaries and accessible phone controls. Actual speaker quality, device/browser restrictions, and real phone audio still require physical-device validation.
