"""Import public website connection details; local folder authority stays local."""

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

from .config import Config


class SetupProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: Literal[1]
    site_url: str
    relay_url: str

    @field_validator("site_url")
    @classmethod
    def site(cls, value):
        return Config.site(value)

    @field_validator("relay_url")
    @classmethod
    def relay(cls, value):
        from urllib.parse import urlsplit

        if any(c.isspace() or ord(c) < 32 for c in value):
            raise ValueError("Relay URL must not contain whitespace or control characters")
        urlsplit(value).port  # Validate port syntax before displaying the invitation.
        return Config.relay(value)


def read_profile(file: Path):
    if file.stat().st_size > 4096:
        raise ValueError("Setup profile is too large")
    return SetupProfile.model_validate(json.loads(file.read_text(encoding="utf-8")))


def configure_profile(config, profile, roots):
    folders = []
    for value in roots.split("|"):
        if not value.strip():
            continue
        path = Path(value.strip()).expanduser().resolve(strict=True)
        if not path.is_dir():
            raise ValueError("Choose existing folders")
        if path == Path(path.anchor):
            raise ValueError("Choose a specific folder instead of an entire drive")
        if str(path) not in folders:
            folders.append(str(path))
    if not folders or len(folders) > 10:
        raise ValueError("Choose between one and ten allowed folders")
    return Config.model_validate(
        {
            **config.model_dump(),
            "site_url": profile.site_url,
            "relay_url": profile.relay_url,
            "phone_relay_url": profile.relay_url,
            "allowed_roots": folders,
        }
    )
