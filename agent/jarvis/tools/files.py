import asyncio
import os
import time
from pathlib import Path

from ..registry import ToolResult, tool
from ..risk import Risk

MAX_SIZE = 8_000_000
EXECUTABLE = {
    ".exe",
    ".com",
    ".bat",
    ".cmd",
    ".ps1",
    ".sh",
    ".py",
    ".js",
    ".vbs",
    ".msi",
    ".app",
    ".lnk",
    ".url",
    ".scr",
    ".hta",
    ".desktop",
    ".command",
    ".jar",
}


def walk(ctx):
    count = 0
    deadline = time.monotonic() + 4
    for root in ctx.sandbox.roots:
        for parent, dirs, files in os.walk(root, followlinks=False):
            dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("node_modules", "venv", "__pycache__")]
            for name in files:
                count += 1
                if count > 20000 or time.monotonic() > deadline:
                    return
                try:
                    yield ctx.sandbox.resolve(str(Path(parent) / name))
                except (PermissionError, OSError):
                    continue


def search(ctx, query, content=False):
    found = []
    for path in walk(ctx):
        if query.casefold() in path.name.casefold():
            found.append({"name": path.name, "path": str(path), "modified": path.stat().st_mtime})
        elif content and path.suffix.lower() in (".txt", ".md", ".csv") and path.stat().st_size < 200000:
            if query.casefold() in path.read_text(errors="replace").casefold():
                found.append({"name": path.name, "path": str(path), "modified": path.stat().st_mtime})
        if len(found) == 30:
            break
    return found


@tool(
    "search_files", Risk.SAFE, "files", "Find files by name within allowed folders; optionally search small text files"
)
async def search_files(ctx, query: str, content: bool = False) -> ToolResult:
    if not query.strip():
        raise ValueError("Provide a search query")
    found = await asyncio.to_thread(search, ctx, query[:100], content)
    return ToolResult(f"Found {len(found)} files.", [{"type": "files", "items": found}], True)


@tool("recent_files", Risk.SAFE, "files", "List the most recently modified files in allowed folders")
async def recent_files(ctx) -> ToolResult:
    paths = await asyncio.to_thread(lambda: sorted(walk(ctx), key=lambda p: p.stat().st_mtime, reverse=True)[:15])
    return ToolResult(
        "Your recent files.", [{"type": "files", "items": [{"name": p.name, "path": str(p)} for p in paths]}], True
    )


@tool("open_file", Risk.SAFE, "files", "Open a nonexecutable document or folder at an absolute allowed path")
async def open_file(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() in EXECUTABLE or any(p.suffix.lower() == ".app" for p in target.parents):
        raise PermissionError("Executable files must be opened through the local app allowlist")
    documents = {
        ".pdf",
        ".txt",
        ".md",
        ".docx",
        ".xlsx",
        ".csv",
        ".pptx",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".gif",
        ".mp3",
        ".mp4",
        ".wav",
        ".flac",
        ".ods",
        ".odt",
        ".odp",
        ".rtf",
    }
    if target.is_file() and target.suffix.lower() not in documents:
        raise PermissionError(
            "Only supported document/image/media files can be opened; scripts, links, macros and HTML are blocked"
        )
    await ctx.os.open_path(target)
    return ToolResult(f"Opened {target.name}.")


@tool("reveal_file", Risk.LOW, "files", "Reveal a file in its containing folder")
async def reveal_file(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    parent = ctx.sandbox.resolve(str(target.parent))
    await ctx.os.open_path(parent)
    return ToolResult(f"Opened the folder containing {target.name}.")


@tool("read_text", Risk.SAFE, "files", "Read a UTF-8 text or Markdown file, at most 24000 characters")
async def read_text(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() not in (".txt", ".md", ".csv", ".json", ".log") or target.stat().st_size > MAX_SIZE:
        raise ValueError("Use a text file smaller than 8 MB")
    text = await asyncio.to_thread(target.read_text, encoding="utf-8", errors="replace")
    return ToolResult(text[:24000], [{"type": "document", "title": target.name, "text": text[:24000]}], True)


@tool(
    "delete_file",
    Risk.CONFIRM,
    "files",
    "Move one file to the recycle bin; never permanently delete or recursively remove folders",
)
async def delete_file(ctx, path: str) -> ToolResult:
    from send2trash import send2trash

    target = ctx.sandbox.resolve(path)
    if not target.is_file():
        raise ValueError("Only individual files can be moved to the recycle bin")
    await asyncio.to_thread(send2trash, str(target))
    return ToolResult(f"Moved {target.name} to the recycle bin. Restore it there to undo.")
