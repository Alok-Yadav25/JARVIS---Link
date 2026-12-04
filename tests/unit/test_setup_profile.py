import json
import os
from unittest.mock import patch

import pytest
import yaml
from jarvis.cli import app
from jarvis.config import Config
from jarvis.setup_profile import SetupProfile, configure_profile, read_profile
from typer.testing import CliRunner


def test_website_profile_import_asks_no_api_key_and_preserves_existing_settings(tmp_path, monkeypatch):
    home = tmp_path / "agent"
    home.mkdir()
    allowed = tmp_path / "Documents"
    allowed.mkdir()
    monkeypatch.setenv("JARVIS_HOME", str(home))
    cfg = Config(name="My trusted laptop", daily_budget=37)
    (home / "config.yaml").write_text(yaml.safe_dump(cfg.model_dump()))
    profile = tmp_path / "jarvis-laptop-setup.json"
    profile.write_text(
        json.dumps({"version": 1, "site_url": "https://jarvis.example", "relay_url": "wss://jarvis.example/ws"})
    )
    with (
        patch("jarvis.cli.getpass.getpass", side_effect=AssertionError("No terminal key prompt")),
        patch("jarvis.cli.start") as start,
    ):
        result = CliRunner().invoke(app, ["setup", "--profile", str(profile)], input=f"y\n{allowed}\n")
    assert result.exit_code == 0, result.output
    saved = Config.model_validate(yaml.safe_load((home / "config.yaml").read_text()))
    assert saved.allowed_roots == [str(allowed)]
    assert saved.site_url == "https://jarvis.example"
    assert saved.phone_relay_url == "wss://jarvis.example/ws"
    assert saved.name == cfg.name and saved.daily_budget == 37
    # Windows uses ACLs rather than POSIX permission bits.
    if os.name != "nt":
        assert (home / "config.yaml").stat().st_mode & 0o777 == 0o600
    assert not (home / ".env").exists()
    start.assert_called_once_with(pairing=True, show_qr=True)


def test_setup_profile_cannot_grant_folders_embed_secrets_or_inject_unsafe_urls(tmp_path):
    good = {"version": 1, "site_url": "https://jarvis.example", "relay_url": "wss://jarvis.example/ws"}
    for changes in (
        {"allowed_roots": ["/"]},
        {"api_key": "gsk_TEST_SECRET"},
        {"site_url": "http://evil.example"},
        {"relay_url": "ws://remote.example/ws"},
        {"site_url": "https://user:secret@jarvis.example"},
        {"version": 2},
    ):
        with pytest.raises(ValueError):
            SetupProfile.model_validate({**good, **changes})
    profile = SetupProfile.model_validate(good)
    for roots in ("", "/", str(tmp_path / "missing")):
        with pytest.raises((ValueError, OSError)):
            configure_profile(Config(), profile, roots)
    oversized = tmp_path / "large.json"
    oversized.write_text(" " * 4097)
    with pytest.raises(ValueError, match="too large"):
        read_profile(oversized)


def test_declining_setup_does_not_change_existing_config(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path / "home"))
    profile = tmp_path / "setup.json"
    profile.write_text(
        json.dumps({"version": 1, "site_url": "https://jarvis.example", "relay_url": "wss://jarvis.example/ws"})
    )
    result = CliRunner().invoke(app, ["setup", "--profile", str(profile)], input="n\n")
    assert result.exit_code != 0
    assert not (tmp_path / "home" / "config.yaml").exists()
