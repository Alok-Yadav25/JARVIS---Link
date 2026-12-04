import os
from pathlib import Path

import yaml
from dotenv import load_dotenv
from pydantic import BaseModel, Field, field_validator


class Models(BaseModel):
    router: str = "openai/gpt-oss-20b"
    planner: str = "openai/gpt-oss-120b"
    fallback: str = "openai/gpt-oss-20b"
    whisper: str = "whisper-large-v3-turbo"
    vision: str = "qwen/qwen3.8-27b"


class Config(BaseModel):
    name: str = "My Laptop"
    relay_url: str = "ws://127.0.0.1:8000/ws"
    site_url: str = "http://127.0.0.1:5173"
    phone_relay_url: str | None = None
    allowed_roots: list[str] = Field(
        default_factory=lambda: [str(Path.home() / n) for n in ("Documents", "Desktop", "Downloads")]
    )
    models: Models = Field(default_factory=Models)
    max_steps: int = Field(default=6, ge=1, le=6)
    max_completion_tokens: int = Field(default=3072, ge=512, le=8192)
    task_timeout: int = Field(default=90, ge=10, le=180)
    daily_budget: int = Field(default=250, ge=1, le=5000)
    commands_per_minute: int = Field(default=30, ge=1, le=60)
    trust_expiry_days: int = Field(default=0, ge=0)
    apps: dict[str, str] = Field(default_factory=dict)
    plugins: list[str] = Field(default_factory=list)

    @field_validator("site_url")
    @classmethod
    def site(cls, value):
        from .pairing_link import validate_site_url

        return validate_site_url(value)

    @field_validator("phone_relay_url")
    @classmethod
    def phone_relay(cls, value):
        return cls.relay(value) if value else None

    @field_validator("relay_url")
    @classmethod
    def relay(cls, value):
        from urllib.parse import urlsplit

        url = urlsplit(value)
        if not url.hostname:
            raise ValueError("Relay URL needs a hostname")
        if url.scheme != "wss" and not (url.scheme == "ws" and url.hostname in ("127.0.0.1", "localhost", "::1")):
            raise ValueError("Use wss outside localhost")
        if url.username or url.password or url.query or url.fragment:
            raise ValueError("Relay URL must not contain credentials or query parameters")
        return value


def home() -> Path:
    path = Path(os.environ.get("JARVIS_HOME", Path.home() / ".jarvis-link")).expanduser().resolve()
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    return path


def load() -> Config:
    folder = home()
    load_dotenv(folder / ".env", override=False)
    file = folder / "config.yaml"
    return Config.model_validate(yaml.safe_load(file.read_text(encoding="utf-8")) or {}) if file.exists() else Config()


def write_private(path: Path, text: str):
    """Replace config/secrets atomically; never create a world-readable intermediate file."""
    import tempfile

    descriptor, temporary = tempfile.mkstemp(prefix=".jarvis-write-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as output:
            output.write(text)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
