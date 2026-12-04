from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from groq import RateLimitError
from jarvis.config import Config
from jarvis.planner import Brain


async def test_groq_rate_limit_uses_fallback_and_bounded_retry(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    brain = Brain(Config())
    response = httpx.Response(
        429,
        request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
        headers={"retry-after": "1"},
    )
    error = RateLimitError("quota", response=response, body=None)
    mock = AsyncMock(side_effect=[error, SimpleNamespace(choices=[])])
    brain.client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=mock)))
    with patch("jarvis.planner.asyncio.sleep", AsyncMock()):
        await brain.complete([{"role": "user", "content": "hello"}])
    assert brain.calls == 2
    assert mock.await_args_list[1].kwargs["model"] == brain.config.models.fallback


async def test_no_key_has_useful_error(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    brain = Brain(Config())
    with pytest.raises(RuntimeError, match="Fast commands still work"):
        await brain.complete([])
