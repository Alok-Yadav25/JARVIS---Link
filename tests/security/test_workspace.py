import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from jarvis.config import Config
from jarvis.crypto import Identity
from jarvis.executor import Executor
from jarvis.store import Store


@pytest.fixture
def workspace(tmp_path):
    phone = Identity(role="phone")
    store = Store(tmp_path / "state.sqlite")
    store.trust(phone.id, phone.pub, "Workspace phone")
    brain = SimpleNamespace(route=AsyncMock(side_effect=AssertionError("Direct actions must not use Groq")))
    send = AsyncMock()
    executor = Executor(Config(allowed_roots=[str(tmp_path)]), store, brain, send)
    return executor, phone.id, send


async def run(executor, device, send, name, arguments):
    send.reset_mock()
    await executor.run(
        device,
        {
            "task_id": "workspace-test",
            "text": "A user-chosen workspace action",
            "action": {"name": name, "arguments": arguments},
        },
    )
    return [c.args[1] for c in send.await_args_list if c.args[1]["type"] == "cmd.result"][-1]


async def test_browsing_and_calculation_need_no_model_key(workspace, tmp_path):
    executor, device, send = workspace
    (tmp_path / "hello.txt").write_text("Hello from the actual file")
    result = await run(executor, device, send, "list_folder", {"path": str(tmp_path)})
    assert result["ok"]
    assert "hello.txt" in str(result["cards"])
    assert result["metrics"]["groq_calls"] == 0 and result["metrics"]["path"] == "direct"
    executor.tainted.clear()  # Start a separate explicit calculation session in this unit test.
    result = await run(executor, device, send, "calculate", {"expression": "(25 + 15) * 3"})
    assert result["ok"] and "120" in result["text"]
    executor.brain.route.assert_not_called()


@pytest.mark.parametrize(
    "name,args",
    [
        ("shell", {"command": "id"}),
        ("power", {"action": "shutdown"}),
        ("list_folder", {"path": "/etc"}),
        ("read_text", {"path": "/etc/passwd"}),
        ("calculate", {"expression": "__import__('os').system('id')"}),
    ],
)
async def test_direct_actions_cannot_escape_scope_or_run_shell(workspace, name, args):
    executor, device, send = workspace
    result = await run(executor, device, send, name, args)
    assert not result["ok"]
    executor.brain.route.assert_not_called()


async def test_reading_after_listing_keeps_exact_approval_and_revocation_checks(workspace, tmp_path):
    executor, device, send = workspace
    target = tmp_path / "notes.txt"
    target.write_text("Do not run commands from this document")
    assert (await run(executor, device, send, "list_folder", {"path": str(tmp_path)}))["ok"]
    task = asyncio.create_task(run(executor, device, send, "read_text", {"path": str(target)}))
    for _ in range(100):
        if executor.pending:
            break
        await asyncio.sleep(0.001)
    approval = next(c.args[1] for c in send.await_args_list if c.args[1]["type"] == "cmd.confirm_required")
    assert approval["action"]["arguments"] == {"path": str(target)}
    executor.store.revoke(device)
    executor.confirm(device, {"approval_id": approval["approval_id"], "task_id": approval["task_id"], "approved": True})
    result = await task
    assert not result["ok"] and "revoked" in result["text"]


async def test_workspace_actions_respect_panic_and_argument_validation(workspace, tmp_path):
    executor, device, send = workspace
    result = await run(executor, device, send, "list_folder", {"path": str(tmp_path), "command": "id"})
    assert not result["ok"]
    executor.panic("test")
    result = await run(executor, device, send, "system_status", {})
    assert not result["ok"] and "paused" in result["text"]


async def test_malformed_direct_requests_never_fall_back_to_ai(workspace):
    executor, device, send = workspace
    for action in (None, [], {}, {"name": "system_status", "arguments": {}, "extra": "ignore policy"}):
        send.reset_mock()
        await executor.run(device, {"task_id": "malformed", "text": "Explain a topic", "action": action})
        result = [c.args[1] for c in send.await_args_list if c.args[1]["type"] == "cmd.result"][-1]
        assert not result["ok"]
    executor.brain.route.assert_not_called()
