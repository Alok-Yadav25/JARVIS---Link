"""Read-only local diagnostics. Does not call Groq, open devices, or contact the relay."""

import importlib.metadata
import importlib.util
import os
import platform
import re
import sys
from pathlib import Path

from .config import home, load


def diagnose():
    checks = []

    def add(check, status, detail):
        checks.append({"check": check, "status": status, "detail": detail})

    add("python", "ok" if sys.version_info >= (3, 11) else "error", platform.python_version())
    try:
        version = importlib.metadata.version("pip")
        numbers = re.match(r"(\d+)\.(\d+)", version)
        current = bool(numbers and tuple(map(int, numbers.groups())) >= (26, 2))
        add(
            "installer",
            "ok" if current else "warn",
            f"pip {version}" if current else 'Upgrade the installer: python -m pip install --upgrade "pip>=26.2"',
        )
    except importlib.metadata.PackageNotFoundError:
        add("installer", "warn", "pip is unavailable in this environment.")

    try:
        config = load()
    except Exception:
        add("configuration", "error", "Invalid local configuration. Run jarvis init or check config.yaml.")
        return checks
    add("configuration", "ok", "Configuration is valid.")
    add(
        "relay",
        "warn" if config.relay_url.startswith("ws:") else "ok",
        "Loopback relay: local development only."
        if config.relay_url.startswith("ws:")
        else "WSS configured; reachability has not been tested.",
    )
    add(
        "groq",
        "ok" if os.getenv("GROQ_API_KEY") else "warn",
        "Key configured locally; API access has not been tested."
        if os.getenv("GROQ_API_KEY")
        else "No Groq key. Fast commands work; planner, vision and Whisper need jarvis init.",
    )
    from urllib.parse import urlsplit

    site_local = urlsplit(config.site_url).hostname in ("127.0.0.1", "localhost", "::1")
    relay_local = urlsplit(config.phone_relay_url or config.relay_url).hostname in ("127.0.0.1", "localhost", "::1")
    add(
        "phone_website",
        "warn" if site_local else "ok",
        "QR points to a local preview; set site_url to a reachable HTTPS website for your phone."
        if site_local
        else "HTTPS website configured for QR links; reachability has not been tested.",
    )
    add(
        "phone_relay",
        "warn" if relay_local else "ok",
        "Phone relay points to localhost; set phone_relay_url to a reachable WSS endpoint."
        if relay_local
        else "WSS phone relay configured; reachability has not been tested.",
    )
    existing = [Path(root).expanduser() for root in config.allowed_roots if Path(root).expanduser().is_dir()]
    add(
        "allowed_roots",
        "ok" if existing else "warn",
        f"{len(existing)} of {len(config.allowed_roots)} configured folders exist.",
    )
    broad = any(p.resolve() in (Path(p.anchor), Path.home().resolve()) for p in existing)
    if broad:
        add(
            "folder_scope",
            "warn",
            "An allowed folder is the home directory or drive root. Prefer specific project/document folders.",
        )
    private_key = home() / "identity.pem"
    add(
        "identity",
        "ok" if private_key.exists() else "warn",
        "Identity exists." if private_key.exists() else "No identity yet. Run jarvis init before pairing.",
    )
    if private_key.exists() and os.name != "nt" and private_key.stat().st_mode & 0o077:
        add(
            "identity_permissions",
            "warn",
            "Private key is readable by other users. Set owner-only permissions (chmod 600).",
        )
    for name, modules in {
        "desktop": ["pyautogui", "pyperclip", "mss", "pynput", "pystray"],
        "web": ["ddgs", "trafilatura", "yt_dlp", "playwright"],
    }.items():
        missing = [module for module in modules if importlib.util.find_spec(module) is None]
        add(
            name,
            "warn" if missing else "ok",
            f"Missing optional packages: {', '.join(missing)}. Install .[{name}]."
            if missing
            else "Packages installed; OS permissions/hardware are not tested.",
        )
    return checks
