# Free-tier deployment — prepared, not performed

The hosted app now serves the website, `/api` account/AI endpoints, and `/ws` laptop relay from **one HTTPS origin**. The Dockerfile builds the frontend and serves it with FastAPI. `render.yaml` has automatic deployment disabled. No cloud resources were created.

## Hosting owner: one-time setup

1. Create a PostgreSQL database on a provider with a free plan, for example Supabase. Use a private database connection string with TLS (`sslmode=require`, or the provider's verified TLS settings). On Supabase use a backend-only database role/connection, not a browser anon key. Prefer its session pooler if your host lacks IPv6. The backend automatically creates and uses a private `jarvis_private` schema and revokes public schema access. Do not add that schema to the Data API exposed schemas or grant browser roles access. The database user needs permission to create/use that schema. Only the backend should access its account tables. A dedicated database role is recommended.
2. Generate a 32-byte vault encryption key once with `python -c "import base64,secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"`. Save it securely with the database backup. Do not commit it. Losing/changing it makes existing saved Groq keys unreadable; users would need to replace their keys. A database backup alone cannot decrypt the vault.
3. Push the source to your own repository. On Render choose a **Free Docker web service** from the repository root using `Dockerfile`, or use the supplied blueprint. Set the environment variables below before enabling cloud accounts.
4. Deploy manually when you are ready. Verify `/health` and that the website loads over HTTPS. Test account creation, saving your own Groq key, and a cloud response. Then pair a real laptop and explicitly connect its AI in Settings.

| Backend variable | Value |
|---|---|
| `PUBLIC_SITE_URL` | Exact canonical origin, e.g. `https://YOUR-APP.onrender.com`, no trailing path/slash |
| `ALLOWED_ORIGINS` | Same exact HTTPS website origin; comma-separated only for intentionally allowed additional WebSocket origins |
| `CLOUD_DATABASE_URL` | Private PostgreSQL connection string with TLS; server secret |
| `CLOUD_VAULT_KEY` | Generated URL-safe base64 32-byte key; server secret |
| `PHONE_DIST` | `/app/phone`, already set by the Dockerfile |
| `MAX_CONNECTIONS` | `200` |

Use **one worker and one instance**: device routes, pairing, AI cancellation and application rate limits are in memory. Account records, session hashes, and encrypted keys live in PostgreSQL and survive host restarts. The backend refuses hosted SQLite so a free host's ephemeral disk cannot silently erase accounts. It fails closed for cloud requests when the database/vault are unconfigured; laptop relay health remains independent.

The website automatically uses its own `/api` and `/ws`. Do not put `GROQ_API_KEY`, `CLOUD_VAULT_KEY`, or database credentials in any `VITE_*` variable. Do not upload the static ZIP alone and expect accounts to work. Separate static hosting needs a same-origin reverse proxy for `/api` and a configured WebSocket relay; the single-service Docker setup avoids cross-site cookies and extra setup.

The Docker server disables access logs and sets security headers. Configure host logs not to capture request bodies, Authorization/Cookie headers, keys, prompts or uploaded audio. TLS termination is handled by the host. Back up the database and vault key separately and restrict host/admin access. No email service, email verification, or password recovery is implemented; accounts accept an email address or existing username and users should save passwords. Password changes and account deletion require the current password. Public multi-instance production operation would need shared rate limiting and additional abuse controls.

## End users: all key setup happens on the website

1. Open the deployed website → Open assistant → Settings → AI connection.
2. Create an account (email or username, password, and password confirmation) and save the password.
3. Enter a Groq key from [Groq Console](https://console.groq.com/keys), choose a model, and select **Validate & save key**. The backend checks model access and encrypts the key; the browser never receives the saved key.
4. Use **Cloud assistant** for chat, writing, coding, study and web research. No laptop is needed. Research explicitly enables Groq's built-in browser search and can use additional Groq quota. Cloud dictation fills a draft for review; browser support varies. Cloud conversations remain in this tab and clear on reload/sign-out; they are not saved in the cloud database.
5. For laptop controls, install the current agent once. Open the deployed site on the laptop → Laptop workspace → Download laptop setup, then run `jarvis setup --profile "jarvis-laptop-setup.json"` from the download folder. Review the website and choose allowed folders locally; QR pairing opens automatically. No Groq-key terminal prompt appears. Scan the QR and compare the four digits on both devices. The agent is required because a browser cannot control a laptop's operating system.
6. With the paired laptop online, select **Connect laptop AI** in Settings. Its configured `site_url` must match `PUBLIC_SITE_URL`. It receives a scoped 30-day AI token over the encrypted channel and saves it with owner-only file permissions. The Groq key stays on the backend. Laptop AI prompts and relevant tool results pass through the backend to Groq; local execution, folder restrictions and approvals remain on the laptop.
7. Use **Laptop workspace** to browse/read supported files and run built-in console commands without Groq. Choose **Laptop controls** for natural-language computer tasks; keep `jarvis run` running. Revoke AI tokens in Settings or remove the saved key to revoke all laptop AI connections. Revoking an AI token does not revoke device pairing; use Devices or `jarvis revoke` for laptop-control trust.

## Free-tier limits

Checked 26 November 2026: [Render Free](https://render.com/docs/free) supports hobby/testing web services but spins down after inactivity and can take about a minute to wake; quotas apply. Render explicitly advises against its free instances for production apps. Its free local filesystem is ephemeral, so do not use it for the database. [Supabase Free](https://supabase.com/pricing) currently includes 500 MB database storage and pauses inactive projects after a week. Free allowances and terms can change. Choose the free tiers and do not enable paid upgrades unless you intend to pay. Groq has its own quotas and usage charges; free hosting does not make unlimited AI calls free.

Reference for [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Data API security](https://supabase.com/docs/guides/api/securing-your-api). No provider account, database, secret, or deployment has been provisioned by this change.
