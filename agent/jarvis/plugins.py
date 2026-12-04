"""Explicitly enabled LOCAL Python plugins. This is an extension mechanism, not a code sandbox."""

import importlib.util
import json
from pathlib import Path

from .registry import TOOLS
from .risk import Risk

SCOPES = {"files", "web", "music", "system", "apps", "screen", "memory", "notifications", "clipboard"}


def load_plugins(root: Path, enabled: list[str]):
    loaded = []
    for name in enabled:
        if not name.replace("_", "").isalnum():
            raise ValueError("Plugin names must contain letters, digits or underscores")
        folder = (root / name).resolve()
        if not folder.is_relative_to(root.resolve()):
            raise ValueError("Plugin path is outside local plugin directory")
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        permissions = set(manifest.get("permissions", []))
        if not permissions <= SCOPES or not manifest.get("description"):
            raise ValueError(f"Invalid plugin manifest: {name}")
        before = set(TOOLS)
        spec = importlib.util.spec_from_file_location(f"jarvis_plugin_{name}", folder / "plugin.py")
        if not spec or not spec.loader:
            raise ValueError("Plugin has no Python entrypoint")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        new = set(TOOLS) - before
        for key in new:
            entry = TOOLS[key]
            if entry.scope not in permissions:
                raise ValueError(f"{name} registered an undeclared permission")
            # Remote tool calls from local extensions always need approval.
            entry.risk = max(entry.risk, Risk.CONFIRM)
        loaded.append(name)
    return loaded
