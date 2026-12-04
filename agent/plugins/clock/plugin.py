from datetime import datetime

from jarvis.registry import ToolResult, tool
from jarvis.risk import Risk


@tool("local_time", Risk.SAFE, "system", "Get the local laptop time and timezone")
async def local_time(ctx) -> ToolResult:
    return ToolResult(datetime.now().astimezone().isoformat(timespec="seconds"))
