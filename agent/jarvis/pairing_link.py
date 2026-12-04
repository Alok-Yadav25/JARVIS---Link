"""Expiring, browser-openable pairing invitations. No private keys or API secrets."""

import base64
import html
import io
import json
import re
import time
import webbrowser
from urllib.parse import urlsplit

import qrcode

from .config import home, write_private


def validate_site_url(value):
    if re.search(r"[\s\x00-\x1f]", value):
        raise ValueError("Site URL must not contain spaces or control characters")
    url = urlsplit(value)
    _ = url.port
    loopback = url.hostname in ("localhost", "127.0.0.1", "::1")
    if not url.hostname or (url.scheme != "https" and not (url.scheme == "http" and loopback)):
        raise ValueError("Site URL must use HTTPS; HTTP is allowed only for localhost previews")
    if url.username or url.password or url.query or url.fragment:
        raise ValueError("Site URL must not contain credentials, query parameters or a fragment")
    return value.rstrip("/")


def make_pairing_link(site_url, relay_url, code, laptop, expires_at=None):
    from .config import Config

    site_url = validate_site_url(site_url)
    Config(relay_url=relay_url)
    if not re.fullmatch(r"[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}", code):
        raise ValueError("Invalid pairing code")
    if not re.fullmatch(r"lp_[a-z2-7]{10}", laptop):
        raise ValueError("Invalid laptop identity")
    payload = {
        "v": 2,
        "code": code,
        "relay": relay_url,
        "laptop": laptop,
        "expires_at": int(expires_at if expires_at is not None else time.time() + 120),
    }
    data = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
    return site_url + "/#pair=" + data


def render_pairing_page(url, name, expires_at, open_browser=False):
    image = qrcode.make(url, error_correction=qrcode.constants.ERROR_CORRECT_L, box_size=8, border=4)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode()
    safe_name, safe_url = html.escape(name), html.escape(url, quote=True)
    page = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Pair {safe_name} · JARVIS Link</title>
<style>*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;padding:32px 20px;display:grid;place-items:center;background:radial-gradient(ellipse at top,#622000,transparent 65%),#090503;color:#fff0de;font-family:system-ui,sans-serif}}main{{max-width:560px;width:100%;text-align:center}}.label{{color:#ffae65;font-size:13px;letter-spacing:2px}}h1{{font-size:clamp(30px,6vw,44px);letter-spacing:-2px;margin:16px 0}}p{{line-height:1.6;color:#d6b59a}}img{{display:block;width:min(100%,400px);height:auto;image-rendering:pixelated;margin:24px auto;border-radius:20px;background:#fff;padding:12px}}a{{color:#ffc38b;overflow-wrap:anywhere}}.expiry{{font-variant-numeric:tabular-nums;font-size:20px;color:#ffbd80}}.expired img{{opacity:.15}}.expired a{{pointer-events:none}}small{{display:block;margin-top:18px;color:#bca18b}}</style>
<main><div class="label">JARVIS LINK · PAIR YOUR PHONE</div><h1>One scan. Your laptop.</h1><p>Scan with your phone’s camera to open the website and fill in the connection details for <strong>{safe_name}</strong>.</p>
<img id="pair-qr" alt="Scan to open the JARVIS website with an expiring pairing invitation" src="data:image/png;base64,{encoded}"><p class="expiry" id="expiry" role="status"></p>
<p><a id="pair-link" href="{safe_url}">Open the pairing link on this computer</a></p><small>Compare the four-digit number on both devices. Type MATCH in the laptop terminal to approve.</small><small>For a phone, configure a reachable HTTPS site and WSS relay. A localhost address opens only on this computer.</small></main>
<script>const end={int(expires_at)}*1000;function tick(){{const left=Math.max(0,Math.ceil((end-Date.now())/1000));document.getElementById('expiry').textContent=left?'Invitation expires in '+left+'s':'Invitation expired. Run jarvis pair again.';if(!left){{document.body.classList.add('expired');document.getElementById('pair-link').removeAttribute('href');}}}}tick();setInterval(tick,1000);</script></html>'''
    path = home() / "pairing.html"
    write_private(path, page)
    if open_browser:
        webbrowser.open(path.as_uri())
    return path
