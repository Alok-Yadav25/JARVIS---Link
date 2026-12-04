import asyncio
import platform
from typing import Literal

from ..registry import ToolResult, tool
from ..risk import Risk


@tool("system_status", Risk.SAFE, "system", "Get battery, memory, CPU and OS status")
async def system_status(ctx) -> ToolResult:
    import psutil

    battery = psutil.sensors_battery()
    data = {
        "OS": platform.system(),
        "CPU": f"{psutil.cpu_percent()}%",
        "Memory": f"{psutil.virtual_memory().percent}%",
        "Battery": f"{battery.percent}%" if battery else "AC power",
        "Charging": battery.power_plugged if battery else True,
    }
    return ToolResult(" · ".join(f"{k}: {v}" for k, v in data.items()), [{"type": "status", "values": data}])


@tool("set_volume", Risk.LOW, "system", "Set master audio volume to a percentage from 0 to 100")
async def set_volume(ctx, level: int) -> ToolResult:
    await ctx.os.volume(level)
    return ToolResult(f"Volume set to {level}%.")


@tool("media_control", Risk.LOW, "system", "Control playback, skip tracks, mute, or adjust volume by one system step")
async def media_control(
    ctx, action: Literal["play_pause", "next", "previous", "mute", "volume_up", "volume_down"]
) -> ToolResult:
    await ctx.os.media(action)
    return ToolResult(f"Media: {action.replace('_', ' ')}.")


@tool("set_brightness", Risk.LOW, "system", "Set monitor brightness from 0 to 100 where supported")
async def set_brightness(ctx, level: int) -> ToolResult:
    import screen_brightness_control as sbc

    if not 0 <= level <= 100:
        raise ValueError("Brightness must be 0–100")
    await asyncio.to_thread(sbc.set_brightness, level)
    return ToolResult(f"Brightness set to {level}%.")


@tool("lock_screen", Risk.LOW, "system", "Lock the laptop screen")
async def lock_screen(ctx) -> ToolResult:
    await ctx.os.lock()
    return ToolResult("Laptop locked.")


@tool("power", Risk.CONFIRM, "system", "Shut down or restart this laptop; always requires exact confirmation")
async def power(ctx, action: Literal["shutdown", "restart"]) -> ToolResult:
    await ctx.os.power(action)
    return ToolResult(f"{action.capitalize()} requested.")


@tool("clipboard_read", Risk.CONFIRM, "clipboard", "Read the clipboard (may contain secrets); requires confirmation")
async def clipboard_read(ctx) -> ToolResult:
    import pyperclip

    text = await asyncio.to_thread(pyperclip.paste)
    return ToolResult(text[:16000], untrusted=True)


@tool("clipboard_write", Risk.LOW, "clipboard", "Copy plain text to the laptop clipboard")
async def clipboard_write(ctx, text: str) -> ToolResult:
    import pyperclip

    if len(text) > 16000:
        raise ValueError("Clipboard text is too long")
    await asyncio.to_thread(pyperclip.copy, text)
    return ToolResult("Copied to the laptop clipboard.")


@tool("open_app", Risk.LOW, "apps", "Open an application by its locally configured allowlist name; no arguments")
async def open_app(ctx, name: str) -> ToolResult:
    from pathlib import Path

    target = ctx.config.apps.get(name.lower())
    if not target or not Path(target).is_absolute() or not Path(target).exists():
        raise PermissionError("Application is not in the local allowlist")
    # No caller-controlled executable or arguments.
    if platform.system() == "Darwin" and target.endswith(".app"):
        await ctx.os.fixed(["open", "-a", target])
    else:
        await asyncio.create_subprocess_exec(target)
    return ToolResult(f"Opened {name}.")


@tool(
    "type_text",
    Risk.CONFIRM,
    "system",
    "Type ASCII plain text into the currently focused app; always requires approval",
)
async def type_text(ctx, text: str) -> ToolResult:
    import pyautogui

    if len(text) > 1000 or not text.isascii() or any(ord(c) < 32 for c in text):
        raise ValueError("Only up to 1000 printable ASCII characters; no Enter or control keys")
    await asyncio.to_thread(pyautogui.write, text, 0.02)
    return ToolResult("Typed the approved text without pressing Enter.")
