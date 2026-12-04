import asyncio

from jarvis.registry import ToolResult, tool
from jarvis.risk import Risk


@tool("count_words", Risk.SAFE, "files", "Count words in a small allowed UTF-8 text file")
async def count_words(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() not in (".txt", ".md") or target.stat().st_size > 1000000:
        raise ValueError("Choose a .txt or .md file under 1 MB")
    text = await asyncio.to_thread(target.read_text, encoding="utf-8")
    return ToolResult(f"{len(text.split())} words.", untrusted=True)
