"""Check tool validation and adapter calls without touching the host desktop or external accounts."""

import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from jarvis.config import Config
from jarvis.executor import Context
from jarvis.registry import load_tools
from jarvis.store import Store
from jarvis.tools import notes, pdf, screen, system


@pytest.fixture
def ctx(tmp_path):
    load_tools()
    ctx = Context(
        Config(allowed_roots=[str(tmp_path)]),
        Store(tmp_path / "state.db"),
        SimpleNamespace(vision=AsyncMock(return_value="A test screen")),
        "test",
        AsyncMock(),
        set(),
    )
    ctx.os = SimpleNamespace(
        volume=AsyncMock(),
        media=AsyncMock(),
        lock=AsyncMock(),
        power=AsyncMock(),
        fixed=AsyncMock(return_value="## main"),
        open_path=AsyncMock(),
    )
    return ctx


async def test_system_tools(ctx, monkeypatch):
    assert "OS:" in (await system.system_status(ctx)).text
    await system.set_volume(ctx, 55)
    ctx.os.volume.assert_awaited_once_with(55)
    await system.media_control(ctx, "mute")
    ctx.os.media.assert_awaited_once_with("mute")
    await system.lock_screen(ctx)
    await system.power(ctx, "restart")
    ctx.os.power.assert_awaited_once_with("restart")
    clipboard = SimpleNamespace(paste=lambda: "test clipboard", copy=MagicMock())
    monkeypatch.setitem(sys.modules, "pyperclip", clipboard)
    assert (await system.clipboard_read(ctx)).untrusted
    await system.clipboard_write(ctx, "hello")
    clipboard.copy.assert_called_once_with("hello")
    brightness = SimpleNamespace(set_brightness=MagicMock())
    monkeypatch.setitem(sys.modules, "screen_brightness_control", brightness)
    await system.set_brightness(ctx, 50)
    with pytest.raises(ValueError):
        await system.set_brightness(ctx, 101)
    keyboard = SimpleNamespace(write=MagicMock())
    monkeypatch.setitem(sys.modules, "pyautogui", keyboard)
    await system.type_text(ctx, "Hello")
    with pytest.raises(ValueError):
        await system.type_text(ctx, "Hello\nshutdown")
    with pytest.raises(PermissionError):
        await system.open_app(ctx, "terminal")


async def test_productivity(ctx, tmp_path):
    await notes.remember(ctx, "course", "physics")
    assert "physics" in (await notes.list_memory(ctx)).text
    await notes.forget(ctx, "course")
    assert not ctx.store.facts()
    assert "main" in (await notes.git_status(ctx, str(tmp_path))).text
    with patch("webbrowser.open", return_value=True) as opened:
        await notes.draft_email(ctx, "test@example.com", "Hello", "A draft only")
        assert opened.call_args[0][0].startswith("mailto:")
    with pytest.raises(ValueError):
        await notes.draft_email(ctx, "a@example.com\r\nBcc:someone@example.com", "bad", "bad")
    await notes.set_reminder(ctx, 1, "test")
    for task in ctx.background:
        task.cancel()
    await __import__("asyncio").gather(*ctx.background, return_exceptions=True)


async def test_screen_and_docx(ctx, tmp_path):
    with patch("jarvis.tools.screen.capture", return_value="ZmFrZSB0ZXN0IGltYWdl"):
        assert (await screen.screenshot(ctx)).cards[0]["type"] == "image"
        assert (await screen.describe_screen(ctx)).text == "A test screen"
    from docx import Document

    path = tmp_path / "notes.docx"
    doc = Document()
    doc.add_paragraph("A real document fixture")
    doc.save(path)
    assert "real document" in (await pdf.read_docx(ctx, str(path))).text
