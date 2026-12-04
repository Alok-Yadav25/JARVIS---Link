import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from jarvis.config import Config
from jarvis.crypto import Identity
from jarvis.executor import Context, Executor
from jarvis.registry import TOOLS, ToolResult
from jarvis.risk import Sandbox
from jarvis.store import Store


@pytest.fixture
def system(tmp_path):
    config = Config(allowed_roots=[str(tmp_path)])
    store = Store(tmp_path / "state.db")
    identity = Identity(role="phone")
    store.trust(identity.id, identity.pub, "Test Phone")
    send = AsyncMock()
    executor = Executor(config, store, SimpleNamespace(calls=0), send)
    return executor, Context(config, store, executor.brain, identity.id, send, set()), send


@pytest.mark.parametrize("boundary", ["panic", "revoke"])
async def test_safety_rechecked_after_progress_delivery(system, monkeypatch, boundary):
    executor, ctx, send = system
    fn = AsyncMock(return_value=ToolResult("must not run"))
    monkeypatch.setattr(TOOLS["system_status"], "fn", fn)

    async def progress(device, payload):
        if payload["type"] == "cmd.progress":
            if boundary == "panic":
                ctx.store.set("paused", True)
            else:
                ctx.store.revoke(device)

    send.side_effect = progress
    with pytest.raises(PermissionError):
        await executor.invoke(ctx, "task", "system_status", {})
    fn.assert_not_called()


async def test_deadline_is_one_timeout_result_not_cancellation(system, monkeypatch):
    executor, ctx, send = system
    ctx.config.task_timeout = 0.03

    async def slow(*args):
        await asyncio.sleep(10)

    monkeypatch.setattr(TOOLS["system_status"], "fn", slow)
    await executor.timed_run(ctx.device, {"task_id": "deadline", "text": "system status"})
    results = [call.args[1] for call in send.await_args_list if call.args[1]["type"] == "cmd.result"]
    assert len(results) == 1
    assert results[0]["task_id"] == "deadline"
    assert "time budget" in results[0]["text"]
    assert any(item["event"] == "command.timeout" for item in ctx.store.logs())


@pytest.mark.parametrize("name", [".ENV", ".Env.production", ".SSH", ".JARVIS-LINK", "IDENTITY.PEM"])
def test_secret_paths_case_insensitive(tmp_path, name):
    path = tmp_path / name
    path.write_text("sensitive fixture")
    with pytest.raises(PermissionError, match="protected"):
        Sandbox([tmp_path]).resolve(str(path))


async def test_reveal_cannot_open_parent_outside_allowed_root(system):
    executor, ctx, _ = system
    ctx.os.open_path = AsyncMock()
    with pytest.raises(PermissionError):
        await executor.invoke(ctx, "task", "reveal_file", {"path": str(ctx.sandbox.roots[0])})
    ctx.os.open_path.assert_not_called()


def test_large_audit_and_legacy_rows_remain_readable(system):
    executor, ctx, _ = system
    ctx.store.log(ctx.device, "large", {"text": "x" * 100100})
    row = ctx.store.logs()[0]
    assert row["data"]["truncated"] is True
    assert len(ctx.store.db.execute("SELECT data FROM audit").fetchone()[0]) < 16000
    ctx.store.db.execute(
        "INSERT INTO audit(ts,device,event,data) VALUES(?,?,?,?)", (1, ctx.device, "legacy", '{"text":"unfinished')
    )
    ctx.store.db.commit()
    assert any(row["data"].get("legacy_invalid_json") for row in ctx.store.logs())


def test_request_ids_survive_store_reopen_and_are_device_bound(system, tmp_path):
    executor, ctx, _ = system
    assert ctx.store.claim_request(ctx.device, "same-id")
    second = Store(tmp_path / "state.db")
    assert not second.claim_request(ctx.device, "same-id")
    assert second.claim_request("another-phone", "same-id")


async def test_revocation_persists_even_when_acknowledgement_fails(system):
    from jarvis.connection import Agent

    executor, ctx, _ = system
    agent = Agent(ctx.config, ctx.store, Identity())
    agent.send = AsyncMock(side_effect=ConnectionError("disconnected"))
    with pytest.raises(ConnectionError):
        await agent.dispatch(ctx.device, {"type": "device.revoke"})
    assert ctx.store.trusted(ctx.device) is None


async def test_clear_context_is_rejected_during_active_task(system):
    from jarvis.connection import Agent

    executor, ctx, _ = system
    agent = Agent(ctx.config, ctx.store, Identity())
    agent.send = AsyncMock()
    agent.executor.history[ctx.device] = [{"role": "user", "content": "important context"}]
    agent.executor.tainted.add(ctx.device)
    active = asyncio.create_task(asyncio.sleep(10))
    agent.executor.tasks[ctx.device] = active
    try:
        await agent.dispatch(ctx.device, {"type": "conversation.clear"})
        assert ctx.device in agent.executor.tainted
        assert agent.executor.history[ctx.device]
    finally:
        active.cancel()
        await asyncio.gather(active, return_exceptions=True)


def test_audit_transfer_budget_counts_utf8_bytes(system):
    executor, ctx, _ = system
    for _ in range(30):
        ctx.store.log(ctx.device, "unicode", {"text": "हिन्दी" * 2000})
    import json

    rows = ctx.store.logs(max_bytes=250000)
    assert 0 < len(rows) < 30
    assert len(json.dumps(rows, ensure_ascii=False).encode("utf-8")) < 251000


async def test_disconnect_cancels_pending_tasks_and_removes_slot(system):
    executor, ctx, send = system
    task = asyncio.create_task(executor.timed_run(ctx.device, {"task_id": "cancel-me", "text": "shutdown"}))
    executor.tasks[ctx.device] = task
    for _ in range(100):
        if executor.pending:
            break
        await asyncio.sleep(0.001)
    assert executor.pending
    await executor.disconnect()
    assert not executor.tasks and not executor.pending
    assert task.cancelled()
    results = [c.args[1] for c in send.await_args_list if c.args[1]["type"] == "cmd.result"]
    assert len(results) == 1 and "cancelled" in results[0]["text"]
