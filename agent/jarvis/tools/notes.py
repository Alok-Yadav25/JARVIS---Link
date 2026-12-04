import asyncio
from urllib.parse import quote

from ..registry import ToolResult, tool
from ..risk import Risk


@tool("create_note", Risk.LOW, "files", "Create a new text note; never overwrite an existing file")
async def create_note(ctx, path: str, text: str) -> ToolResult:
    target = ctx.sandbox.resolve(path, exists=False)
    if target.suffix.lower() not in (".txt", ".md") or len(text) > 24000:
        raise ValueError("Notes must be .txt/.md and under 24000 characters")
    with target.open("x", encoding="utf-8") as f:
        f.write(text)
    return ToolResult(f"Created {target.name}.")


@tool(
    "set_reminder", Risk.LOW, "notifications", "Notify this phone after 1–86400 seconds while the agent stays running"
)
async def set_reminder(ctx, seconds: int, message: str) -> ToolResult:
    if not 1 <= seconds <= 86400 or len(message) > 500:
        raise ValueError("Use 1–86400 seconds and at most 500 characters")

    async def remind():
        await asyncio.sleep(seconds)
        await ctx.notify({"type": "event.notify", "text": message})

    task = asyncio.create_task(remind())
    ctx.background.add(task)
    task.add_done_callback(ctx.background.discard)
    return ToolResult(f"Reminder set for {seconds} seconds. Keep the agent running.")


@tool("git_status", Risk.SAFE, "files", "Read git status for a repository within allowed folders; no git writes")
async def git_status(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if not target.is_dir():
        raise ValueError("Choose a repository folder")
    text = await ctx.os.fixed(
        ["git", "--no-optional-locks", "-c", "core.fsmonitor=false", "-C", str(target), "status", "--short", "--branch"]
    )
    return ToolResult(text, untrusted=True)


@tool("draft_email", Risk.LOW, "web", "Open an email draft in the local mail app; does not send")
async def draft_email(ctx, recipient: str, subject: str, body: str) -> ToolResult:
    import re
    import webbrowser

    if not re.fullmatch(r"[^\s@?&\r\n]+@[^\s@?&\r\n]+\.[^\s@?&\r\n]+", recipient):
        raise ValueError("Provide one valid email address")
    if len(body) > 4000 or len(subject) > 200:
        raise ValueError("Email draft is too long")
    await asyncio.to_thread(webbrowser.open, f"mailto:{quote(recipient)}?subject={quote(subject)}&body={quote(body)}")
    return ToolResult("Opened an email draft. Review and send it in your mail app.")


@tool("remember", Risk.LOW, "memory", "Save an explicit user-provided fact; never infer or store secrets")
async def remember(ctx, key: str, value: str) -> ToolResult:
    ctx.store.remember(key, value)
    return ToolResult(f"Remembered {key}.")


@tool("forget", Risk.LOW, "memory", "Delete one saved fact by key")
async def forget(ctx, key: str) -> ToolResult:
    ctx.store.forget(key)
    return ToolResult(f"Forgot {key}.")


@tool("list_memory", Risk.SAFE, "memory", "List saved user facts")
async def list_memory(ctx) -> ToolResult:
    return ToolResult(str(ctx.store.facts()), [{"type": "status", "values": ctx.store.facts()}], True)
