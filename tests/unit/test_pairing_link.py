import base64
import html
import json
import os
import re
import time
from unittest.mock import patch

import pytest
from jarvis.cli import app
from jarvis.config import Config
from jarvis.crypto import Identity
from jarvis.pairing_link import make_pairing_link, render_pairing_page
from typer.testing import CliRunner


def test_invite_contains_site_relay_expiry_and_public_identity_only():
    identity = Identity()
    expires = int(time.time() + 120)
    url = make_pairing_link("https://assistant.example", "wss://relay.example/ws", "ABC234", identity.id, expires)
    assert url.startswith("https://assistant.example/#pair=")
    encoded = url.split("#pair=")[1]
    data = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
    assert data == {
        "v": 2,
        "code": "ABC234",
        "relay": "wss://relay.example/ws",
        "laptop": identity.id,
        "expires_at": expires,
    }
    assert "?" not in url and identity.pub not in url


@pytest.mark.parametrize(
    "site",
    [
        "http://public.example",
        "https://name:password@example.com",
        "https://example.com/#key",
        "https://example.com/?token=secret",
    ],
)
def test_site_rejects_insecure_urls_and_secret_parameters(site):
    with pytest.raises(ValueError):
        Config(site_url=site)


def test_pairing_page_has_real_qr_expiry_and_escaped_name(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    expires = int(time.time() + 120)
    url = make_pairing_link("https://site.example", "wss://relay.example/ws", "ABC234", Identity().id, expires)
    with patch("jarvis.pairing_link.webbrowser.open") as opened:
        path = render_pairing_page(url, "<script>BAD</script>", expires, open_browser=True)
        opened.assert_called_once_with(path.as_uri())
    text = path.read_text()
    assert "&lt;script&gt;BAD&lt;/script&gt;" in text
    assert "data:image/png;base64," in text and str(expires) in text
    assert html.escape(url, quote=True) in text
    assert re.search(r"base64,[A-Za-z0-9+/=]+", text)
    if os.name != "nt":
        assert path.stat().st_mode & 0o777 == 0o600


def test_pair_command_accepts_public_phone_endpoints_without_deploying():
    with patch("jarvis.cli.start") as start:
        result = CliRunner().invoke(
            app,
            [
                "pair",
                "--site-url",
                "https://site.example",
                "--phone-relay-url",
                "wss://relay.example/ws",
                "--no-show-qr",
            ],
        )
    assert result.exit_code == 0
    start.assert_called_once_with(
        pairing=True, site_url="https://site.example", phone_relay_url="wss://relay.example/ws", show_qr=False
    )
