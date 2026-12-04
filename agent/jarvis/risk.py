from enum import IntEnum
from pathlib import Path, PureWindowsPath


class Risk(IntEnum):
    SAFE = 0
    LOW = 1
    CONFIRM = 2
    BLOCKED = 3


class Sandbox:
    def __init__(self, roots):
        self.roots = [Path(r).expanduser().resolve() for r in roots]

    def resolve(self, raw: str, exists=True) -> Path:
        windows = PureWindowsPath(raw)
        if raw.startswith(("\\\\", "//")) or (windows.drive and any(":" in p for p in windows.parts[1:])):
            raise PermissionError("Network/device paths and alternate data streams are blocked")
        path = Path(raw).expanduser()
        if ".." in path.parts or not path.is_absolute():
            raise PermissionError("Use an absolute path inside an allowed folder; traversal is blocked")
        if path.is_symlink():
            raise PermissionError("Direct symlink targets are not allowed")
        path = path.resolve(strict=exists)
        if not any(path.is_relative_to(root) for root in self.roots):
            raise PermissionError("Path is outside allowed folders")
        # Tools must never read local secrets, even if an allowed root was configured broadly.
        protected = {".env", ".ssh", ".gnupg", ".aws", ".jarvis-link", ".local-cloud", "identity.pem", "cloud-ai.json"}
        if any(p.casefold() in protected or p.casefold().startswith(".env.") for p in path.parts):
            raise PermissionError("Secret and identity files are protected")
        return path


def effective_risk(base: Risk, tainted: bool) -> Risk:
    # After consuming external content, ALL subsequent tool calls need exact approval.
    return max(base, Risk.CONFIRM) if tainted else base
