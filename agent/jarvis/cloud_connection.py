"""Laptop stores only a scoped, revocable AI token, never the hosted Groq key."""

import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from .config import home, write_private


def validate_connection(config, endpoint, token):
    expected = config.site_url.rstrip("/") + "/api/agent/openai/v1"
    url = urlsplit(endpoint)
    if endpoint != expected or url.username or url.password or url.query or url.fragment:
        raise ValueError("AI connection must use the website address configured on this laptop")
    if not re.fullmatch(r"jl_[A-Za-z0-9_-]{40,100}", token):
        raise ValueError("Invalid laptop AI credential")
    return {"endpoint": endpoint, "token": token}


def saved_connection(config):
    import os

    file = Path(os.environ.get("JARVIS_HOME", Path.home() / ".jarvis-link")) / "cloud-ai.json"
    try:
        value = json.loads(file.read_text())
        return validate_connection(config, value["endpoint"], value["token"])
    except (OSError, ValueError, KeyError, TypeError):
        return None


def save_connection(config, endpoint, token, peer):
    value = validate_connection(config, endpoint, token)
    write_private(home() / "cloud-ai.json", json.dumps({**value, "peer": peer}))
    return value


def remove_connection(peer=None):
    file = home() / "cloud-ai.json"
    try:
        if peer is None or json.loads(file.read_text()).get("peer") == peer:
            file.unlink(missing_ok=True)
    except (OSError, ValueError):
        pass
