# Scan-to-pair from your laptop

The laptop agent now opens a QR page when you run `jarvis pair`. Scan it with the phone’s normal camera. It opens the configured website and fills in the relay, short-lived code and expected laptop identity. Review the connection, tap **Connect laptop**, compare the four-digit number, approve on the phone, then type `MATCH` in the laptop terminal.

This feature does not create hosting or a tunnel. The phone must be able to reach the website over HTTPS and the relay over WSS. A localhost QR is useful only for same-computer development. Nothing has been deployed automatically.

## Easier website setup

With the current agent installed, open the deployed site on the laptop → Laptop workspace → Download laptop setup. From the download folder run `jarvis setup --profile "jarvis-laptop-setup.json"`. Review the website/relay, choose allowed folders locally, and QR pairing starts automatically. No API key is entered in the terminal. The profile contains public connection details only; manual `jarvis init` remains available. See [Laptop workspace](LAPTOP_WORKSPACE.md).

## One-time manual configuration

`jarvis init` now asks for:

| Setting | Example | Purpose |
|---|---|---|
| Laptop relay URL | `wss://your-relay.example/ws` | Where the laptop agent connects |
| Website URL | `https://your-site.example` | What the phone camera opens |
| Phone relay URL | `wss://your-relay.example/ws` | What the phone connects to; blank uses the laptop relay |

Store these in the local `config.yaml` through the setup prompts, or set them directly:

```yaml
relay_url: wss://your-relay.example/ws
site_url: https://your-site.example
phone_relay_url: wss://your-relay.example/ws
```

If a local relay is exposed through a temporary tunnel, the laptop may use `ws://127.0.0.1:8000/ws` while `phone_relay_url` points to the tunnel’s WSS URL. Set the relay’s `ALLOWED_ORIGINS` to the exact HTTPS website origin. The deployed website and relay setup remains documented in DEPLOY.md.

## Show the QR

In the activated virtual environment:

```bash
jarvis pair
```

The command prints a terminal QR and opens a larger browser QR on the laptop. It also prints the six-character code for manual entry. If the system cannot open a browser, open the printed local HTML file or use the terminal QR/code. The QR page includes a live expiry countdown and stops offering the link after expiry. Run `jarvis pair` again to generate a fresh invitation.

You can override addresses for a single session:

```bash
jarvis pair --site-url https://your-site.example --phone-relay-url wss://your-relay.example/ws
```

Use `--no-show-qr` for terminal-only operation. The browser QR is a private local `~/.jarvis-link/pairing.html` file, overwritten by the next generated QR. `jarvis doctor` reports when the website or phone relay still points to localhost. After pairing, normal sessions need only `jarvis run`.

## On the phone

1. Scan with the normal camera and open the website link.
2. Review the prefilled relay and laptop identity. Tap **Connect laptop**; relay connection and code submission happen together.
3. Confirm that both devices show the same comparison number.
4. Approve on the phone and type `MATCH` on the laptop.

The app’s in-page camera scanner also accepts the new links and the older raw JSON QR format. A new link scanned from a different website origin asks you to open the website shown by the laptop. Expired or malformed invitations are refused. Manual code entry remains available.

## Invitation and trust boundaries

The QR URL carries versioned pairing data in a URL fragment (`#pair=...`), including the relay URL, code, expected public laptop ID, and expiry. Fragments are not sent in the HTTP request. The application immediately removes the fragment from the address bar/history entry and keeps the invitation in memory for review. No Groq key, private identity key, local file contents or persistent session keys are placed in the QR.

The invitation is not a trust grant. The relay still enforces its 120-second, single-use code, and both devices must approve the same numeric comparison. The browser checks the expected laptop ID against the offered peer. Changing the URL timestamp does not extend the relay’s actual code expiry. Cancelling the dialog aborts pending invitation submission.

## Verification

Automated integration tests render the real laptop QR image, decode it with the browser’s QR decoder library, navigate to that decoded link, pair a disposable agent, execute an encrypted read-only command, deny a power action, trigger panic and revoke trust. Separate tests cover expiry, identity substitution, local file permissions, escaping, URL validation and CLI address overrides. Actual phone-camera scanning across physical networks is not yet verified.
