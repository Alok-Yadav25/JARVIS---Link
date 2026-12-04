# Local plugin SDK

Plugins are optional **trusted local Python code**, disabled by default. A manifest validates declared registration scopes; it is not an OS sandbox. The phone and model cannot install or enable plugins.

Two working examples are in `agent/plugins/clock` and `agent/plugins/word_count`. Copy the chosen directory to `~/.jarvis-link/plugins/NAME`, inspect its code, and add `plugins: [NAME]` to the local config. Restart the agent. Tool calls from all plugins are escalated to confirmation regardless of their declared base risk.

A plugin directory contains `manifest.json` with a nonempty description and `permissions` from: files, web, music, system, apps, screen, memory, notifications, clipboard. It contains a `plugin.py` entrypoint registering unique tools:

```python
from jarvis.registry import tool, ToolResult
from jarvis.risk import Risk

@tool('my_tool', Risk.LOW, 'files', 'A precise description visible to the planner and user')
async def my_tool(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    return ToolResult(f'Validated {target.name}.')
```

Every parameter except `ctx` must be typed. Extra/incorrect arguments are rejected by strict Pydantic models. Use enums/Literal for finite choices. Validate length/ranges inside the function. All file access must go through `ctx.sandbox.resolve`; never accept an executable, script or shell command. Return `untrusted=True` for any external text or filenames you consume. Call `ctx.notify` only for explicitly requested notifications. Risk, audit, taint and approval enforcement are shared with built-in tools.

Plugins can access the same OS permissions as the agent at import time. Only install plugins you personally trust; the confirmation gate cannot sandbox malicious plugin code. The loader rejects invalid names, duplicate tool registrations and undeclared scopes and fails closed at startup.
