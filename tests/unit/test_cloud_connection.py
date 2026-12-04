import json
import os

import pytest
from jarvis.cloud_connection import remove_connection, save_connection, saved_connection, validate_connection
from jarvis.config import Config
from jarvis.planner import Brain


def test_laptop_cloud_endpoint_is_pinned_to_native_config(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    cfg = Config(site_url="https://my-site.example")
    token = "jl_" + "x" * 54
    endpoint = cfg.site_url + "/api/agent/openai/v1"
    for malicious in ("https://evil.example/api/agent/openai/v1", endpoint + "?leak=1", endpoint + "/else"):
        with pytest.raises(ValueError):
            validate_connection(cfg, malicious, token)
    save_connection(cfg, endpoint, token, "ph_test")
    assert saved_connection(cfg)["token"] == token
    file = tmp_path / "cloud-ai.json"
    # Windows uses ACLs rather than POSIX permission bits.
    if os.name != "nt":
        assert file.stat().st_mode & 0o777 == 0o600
    assert "gsk_" not in file.read_text()
    remove_connection("ph_different")
    assert file.exists()
    remove_connection("ph_test")
    assert not file.exists()


async def test_brain_uses_scoped_token_without_exposing_it(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    cfg = Config(site_url="https://my-site.example")
    token = "jl_" + "z" * 54
    save_connection(cfg, cfg.site_url + "/api/agent/openai/v1", token, "ph_test")
    brain = Brain(cfg)
    assert brain.client.api_key == token
    assert str(brain.client.base_url) == cfg.site_url + "/api/agent/openai/v1/"
    assert brain.status()["cloud"]
    assert token not in json.dumps(brain.status())
    await brain.use_cloud()
    assert not brain.status()["configured"]


async def test_agent_cloud_setup_updates_runtime_and_audit_without_secrets(tmp_path, monkeypatch):
    from unittest.mock import AsyncMock

    from jarvis.connection import Agent
    from jarvis.crypto import Identity
    from jarvis.risk import Sandbox
    from jarvis.store import Store

    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    cfg = Config(site_url="https://my-site.example", allowed_roots=[str(tmp_path)])
    agent = Agent(cfg, Store(tmp_path / "state.db"), Identity())
    agent.send = AsyncMock()
    token = "jl_" + "x" * 54
    await agent.dispatch(
        "ph_test", {"type": "settings.cloud.connect", "endpoint": cfg.site_url + "/api/agent/openai/v1", "token": token}
    )
    assert agent.executor.brain.cloud
    assert agent.send.await_args_list[0].args[1]["groq"]["cloud"]
    assert token not in json.dumps(agent.store.logs())
    with pytest.raises(PermissionError):
        Sandbox(cfg.allowed_roots).resolve(str(tmp_path / "cloud-ai.json"))
    await agent.dispatch("ph_test", {"type": "settings.cloud.disconnect"})
    assert not agent.executor.brain.cloud
    assert not (tmp_path / "cloud-ai.json").exists()
    await agent.executor.brain.close()


async def test_native_ai_setup_rejection_is_acknowledged_without_storing_credential(tmp_path, monkeypatch):
    from unittest.mock import AsyncMock

    from jarvis.connection import Agent
    from jarvis.crypto import Identity
    from jarvis.store import Store

    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    agent = Agent(Config(site_url="https://trusted.example"), Store(tmp_path / "state.sqlite"), Identity())
    agent.send = AsyncMock()
    await agent.dispatch(
        "ph_test",
        {
            "type": "settings.cloud.connect",
            "request_id": "request-test",
            "endpoint": "https://evil.example/api/agent/openai/v1",
            "token": "jl_" + "x" * 54,
        },
    )
    ack = next(c.args[1] for c in agent.send.await_args_list if c.args[1]["type"] == "settings.cloud.result")
    assert ack["request_id"] == "request-test" and not ack["ok"]
    assert not (tmp_path / "cloud-ai.json").exists()
    await agent.executor.brain.close()
