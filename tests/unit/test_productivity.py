import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from jarvis.config import Config
from jarvis.crypto import Identity
from jarvis.executor import Context, Executor
from jarvis.planner import Brain, tool_context
from jarvis.store import Store
from jarvis.tools.productivity import (
    analyze_csv,
    arithmetic,
    calculate,
    convert_units,
    create_folder,
    file_info,
    list_folder,
    text_statistics,
)


@pytest.fixture
def ctx(tmp_path):
    return Context(
        Config(allowed_roots=[str(tmp_path)]), Store(tmp_path / "state.db"), None, "test", AsyncMock(), set()
    )


@pytest.mark.parametrize(
    "expression",
    ["__import__('os').system('id')", "(1).__class__", "2**999999", "2**.5", "1/0", "True", "[1,2]", "1e309"],
)
def test_calculator_rejects_code_and_unbounded_math(expression):
    with pytest.raises(ValueError):
        arithmetic(expression)


async def test_calculator_conversions_and_text_counts(ctx):
    assert (await calculate(ctx, "(20 + 5) * 4")).text.endswith("= 100")
    assert "= 1000 m" in (await convert_units(ctx, 1.0, "km", "m")).text
    assert "= 1 GiB" in (await convert_units(ctx, 1024.0, "MiB", "GiB")).text
    with pytest.raises(ValueError):
        await convert_units(ctx, 1.0, "USD", "INR")
    with pytest.raises(ValueError):
        await convert_units(ctx, float("nan"), "m", "km")
    assert (await text_statistics(ctx, "Hello world\nAgain")).cards[0]["values"]["Words"] == 3


async def test_folder_tools_do_not_escape_or_overwrite(ctx, tmp_path):
    path = tmp_path / "notes"
    await create_folder(ctx, str(path))
    with pytest.raises(FileExistsError):
        await create_folder(ctx, str(path))
    (path / "note.txt").write_text("data")
    (path / ".env").write_text("SECRET")
    items = (await list_folder(ctx, str(path))).cards[0]["items"]
    assert [item["name"] for item in items] == ["note.txt"]
    assert (await file_info(ctx, str(path / "note.txt"))).cards[0]["values"]["Bytes"] == 4
    with pytest.raises(PermissionError):
        await file_info(ctx, str(path / ".env"))
    with pytest.raises(PermissionError):
        await create_folder(ctx, str(tmp_path / ".." / "escape"))


async def test_csv_summary_is_bounded_and_does_not_execute_formulas(ctx, tmp_path):
    path = tmp_path / "data.csv"
    path.write_text('name,value\nOne,10\nTwo,20\n"=CMD()",\n')
    result = await analyze_csv(ctx, str(path))
    assert "3 rows, 2 columns" in result.text and "mean 15" in result.text
    assert result.untrusted
    path.write_text("header\n" + "row\n" * 5001)
    with pytest.raises(ValueError, match="5000"):
        await analyze_csv(ctx, str(path))


def test_tool_context_preserves_paths_and_links_but_drops_binary_images():
    output = tool_context(
        "Found 1 file",
        [
            {"type": "files", "items": [{"name": "notes.txt", "path": "/allowed/notes.txt"}]},
            {"type": "image", "src": "data:image/jpeg;base64,PRIVATE_IMAGE"},
        ],
    )
    assert "/allowed/notes.txt" in output and "PRIVATE_IMAGE" not in output
    assert output.endswith("</untrusted_data>")


async def test_groq_access_check_uses_models_endpoint_and_never_reports_key(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    brain = Brain(Config())
    brain.client = SimpleNamespace(
        models=SimpleNamespace(
            list=AsyncMock(return_value=SimpleNamespace(data=[SimpleNamespace(id="openai/gpt-oss-120b", active=True)]))
        )
    )
    report = await brain.check_models()
    assert report["planner"]["available"] and not report["whisper"]["available"]
    assert "key" not in json.dumps(report).lower()
    assert brain.status()["tool_count"] == 40


async def test_groq_can_chain_existing_and_new_tools(tmp_path):
    config = Config(allowed_roots=[str(tmp_path)])
    store = Store(tmp_path / "test.db")
    phone = Identity(role="phone")
    store.trust(phone.id, phone.pub, "Test")
    call = SimpleNamespace(id="calc", function=SimpleNamespace(name="calculate", arguments='{"expression":"25*4"}'))
    call2 = SimpleNamespace(
        id="note",
        function=SimpleNamespace(
            name="create_note", arguments=json.dumps({"path": str(tmp_path / "answer.txt"), "text": "100"})
        ),
    )
    first = SimpleNamespace(
        content=None,
        tool_calls=[call, call2],
        model_dump=lambda **kw: {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": "calc",
                    "type": "function",
                    "function": {"name": "calculate", "arguments": call.function.arguments},
                },
                {
                    "id": "note",
                    "type": "function",
                    "function": {"name": "create_note", "arguments": call2.function.arguments},
                },
            ],
        },
    )
    final = SimpleNamespace(
        content="Calculated 100 and saved your note.",
        tool_calls=None,
        model_dump=lambda **kw: {"role": "assistant", "content": "Calculated 100 and saved your note."},
    )
    brain = SimpleNamespace(
        route=AsyncMock(return_value="multi_step"),
        complete=AsyncMock(
            side_effect=[
                SimpleNamespace(choices=[SimpleNamespace(message=first)]),
                SimpleNamespace(choices=[SimpleNamespace(message=final)]),
            ]
        ),
    )
    send = AsyncMock()
    executor = Executor(config, store, brain, send)
    await executor.run(
        phone.id, {"task_id": "test", "text": "Calculate twenty-five times four and save the answer in a new note"}
    )
    result = [c.args[1] for c in send.await_args_list if c.args[1]["type"] == "cmd.result"][-1]
    assert result["ok"] and (tmp_path / "answer.txt").read_text() == "100"
    assert store.actions_today(phone.id) == 2
    assert "25*4 = 100" in str(brain.complete.await_args_list[-1].args)
