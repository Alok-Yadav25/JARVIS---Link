import asyncio
import json
import time
import uuid
from dataclasses import dataclass, field

from .os_adapter import Desktop
from .planner import SYSTEM, history_context, request_calls, tool_context, untrusted
from .registry import TOOLS, load_tools
from .risk import Risk, Sandbox, effective_risk
from .router import fast_route

# Explicit UI actions use the same executor and approvals as model-selected tools.
DIRECT_TOOLS = {
    "list_folder",
    "search_files",
    "recent_files",
    "read_text",
    "file_info",
    "open_file",
    "reveal_file",
    "read_pdf",
    "read_docx",
    "system_status",
    "calculate",
    "set_volume",
    "set_brightness",
    "media_control",
}


@dataclass
class Context:
    config: object
    store: object
    brain: object
    device: str
    notify: object
    background: set
    tainted: bool = False
    sandbox: object = field(init=False)
    os: object = field(default_factory=Desktop)

    def __post_init__(self):
        self.sandbox = Sandbox(self.config.allowed_roots)


class Executor:
    def __init__(self, config, store, brain, send):
        load_tools()
        self.config, self.store, self.brain, self.send = config, store, brain, send
        self.pending = {}
        self.background = set()
        self.history = {}
        self.tainted = set()
        self.tasks = {}

    async def emit(self, device, payload):
        if await self.send(device, payload) is False:
            raise ConnectionError("Phone channel is unavailable")

    async def finish(self, device, payload):
        try:
            await self.emit(device, payload)
        except Exception as exc:
            self.store.log(device, "delivery.failed", {"task_id": payload.get("task_id"), "error": type(exc).__name__})

    def enabled(self):
        if self.store.get("paused", False):
            raise PermissionError("Execution is paused. Re-enable it locally with jarvis resume.")

    def trusted(self, device):
        if not self.store.trusted(device, self.config.trust_expiry_days):
            raise PermissionError("This phone has been revoked or its trust has expired")

    async def invoke(self, ctx, task_id, name, arguments):
        self.enabled()
        self.trusted(ctx.device)
        entry = TOOLS.get(name)
        if not entry or entry.risk == Risk.BLOCKED:
            self.store.log(ctx.device, "tool.blocked", {"name": name})
            raise PermissionError("Tool is not allowed")
        args = entry.arguments(arguments)
        risk = effective_risk(entry.risk, ctx.tainted)
        if risk >= Risk.CONFIRM:
            approval = str(uuid.uuid4())
            future = asyncio.get_running_loop().create_future()
            self.pending[approval] = (ctx.device, future, task_id)
            exact = {"tool": name, "arguments": args, "risk": int(risk)}
            self.store.log(ctx.device, "approval.request", {"id": approval, **exact})
            await self.emit(
                ctx.device,
                {
                    "type": "cmd.confirm_required",
                    "task_id": task_id,
                    "approval_id": approval,
                    "action": exact,
                    "expires_in": 60,
                    "reason": "External content was read in this conversation." if ctx.tainted else entry.description,
                },
            )
            try:
                approved = await asyncio.wait_for(future, 60)
            except TimeoutError as exc:
                raise PermissionError("Approval expired. Nothing was executed for this step.") from exc
            finally:
                self.pending.pop(approval, None)
            self.store.log(ctx.device, "approval.result", {"id": approval, "approved": approved, **exact})
            if not approved:
                raise PermissionError("Action denied. Nothing was executed for this step.")
        # Always recheck after the asynchronous approval boundary.
        self.enabled()
        self.trusted(ctx.device)
        if self.store.actions_today(ctx.device) >= self.config.daily_budget:
            raise PermissionError("Daily action budget reached")
        self.store.log(
            ctx.device, "tool.start", {"task_id": task_id, "name": name, "arguments": args, "risk": int(risk)}
        )
        await self.emit(
            ctx.device,
            {"type": "cmd.progress", "task_id": task_id, "text": entry.description, "tool": name, "risk": int(risk)},
        )
        start = time.perf_counter()
        try:
            # Sending progress yields to panic/revocation handlers. Recheck after it.
            self.enabled()
            self.trusted(ctx.device)
            result = await entry.fn(ctx, **args)
        except ImportError as exc:
            raise RuntimeError(
                f"Install the optional desktop/web dependencies locally for {name}. See README."
            ) from exc
        self.store.log(
            ctx.device,
            "tool.result",
            {"name": name, "text": result.text[:2000], "latency_ms": round((time.perf_counter() - start) * 1000)},
        )
        ctx.tainted = ctx.tainted or result.untrusted
        if ctx.tainted:
            self.tainted.add(ctx.device)
        return result

    def confirm(self, device, payload):
        item = self.pending.get(payload.get("approval_id"))
        if item and item[0] == device and item[2] == payload.get("task_id") and not item[1].done():
            item[1].set_result(payload.get("approved") is True)

    def cancel(self, device):
        task = self.tasks.get(device)
        if task:
            task.cancel()
        for _, (owner, future, _) in list(self.pending.items()):
            if owner == device and not future.done():
                future.cancel()

    def panic(self, source):
        self.store.set("paused", True)
        self.store.log(source, "panic", {"paused": True})
        for device in list(self.tasks):
            self.cancel(device)

    async def run(self, device, payload):
        task_id = str(payload.get("task_id") or uuid.uuid4())[:80]
        started = time.perf_counter()
        request_calls.set(0)
        ctx = Context(
            self.config,
            self.store,
            self.brain,
            device,
            lambda p: self.emit(device, p),
            self.background,
            device in self.tainted,
        )
        cards = []
        text = str(payload.get("text", "")).strip()
        try:
            self.enabled()
            self.trusted(device)
            if payload.get("audio"):
                if "action" in payload:
                    raise ValueError("Workspace actions accept typed arguments, not audio")
                import base64

                audio = base64.b64decode(payload["audio"], validate=True)
                text = await self.brain.transcribe(audio, str(payload.get("mime", "audio/webm")))
                await self.emit(device, {"type": "cmd.transcript", "task_id": task_id, "text": text})
            if not text or len(text) > 4000:
                raise ValueError("Use a command between 1 and 4000 characters")
            self.store.log(device, "command", {"task_id": task_id, "text": text})
            direct = payload.get("action")
            is_direct = "action" in payload
            intent = fast_route(text)
            path = "direct" if is_direct else "fast" if intent else "groq"
            if is_direct:
                if (
                    not isinstance(direct, dict)
                    or set(direct) != {"name", "arguments"}
                    or not isinstance(direct["name"], str)
                    or direct["name"] not in DIRECT_TOOLS
                    or not isinstance(direct["arguments"], dict)
                ):
                    raise PermissionError("Choose a supported laptop workspace action")
                result = await self.invoke(ctx, task_id, direct["name"], direct["arguments"])
                answer, cards = result.text, result.cards or []
            elif intent:
                result = await self.invoke(ctx, task_id, intent.tool, intent.args)
                answer, cards = result.text, result.cards or []
            else:
                await self.emit(
                    device, {"type": "cmd.progress", "task_id": task_id, "text": "Understanding your request…"}
                )
                route = await self.brain.route(text)
                messages = [{"role": "system", "content": SYSTEM}]
                messages += self.history.get(device, [])[-8:]
                # Facts cannot introduce tool or policy instructions.
                if self.store.facts():
                    messages.append({"role": "user", "content": "Saved user facts: " + untrusted(self.store.facts())})
                    ctx.tainted = True
                    self.tainted.add(device)
                messages.append({"role": "user", "content": text})
                executed = 0
                schemas = [t.schema() for t in TOOLS.values() if t.risk < Risk.BLOCKED]
                while True:
                    response = await self.brain.complete(
                        messages,
                        schemas if executed < self.config.max_steps else None,
                        self.config.models.router if route == "chat" else None,
                    )
                    msg = response.choices[0].message
                    messages.append(msg.model_dump(exclude_none=True))
                    if not msg.tool_calls:
                        answer = msg.content or "Finished."
                        break
                    for call in msg.tool_calls:
                        if executed >= self.config.max_steps:
                            raise RuntimeError("Six-step task limit reached. Ask a follow-up to continue.")
                        result = await self.invoke(
                            ctx, task_id, call.function.name, json.loads(call.function.arguments)
                        )
                        executed += 1
                        cards.extend(result.cards or [])
                        messages.append(
                            {
                                "role": "tool",
                                "tool_call_id": call.id,
                                "content": tool_context(result.text, result.cards),
                            }
                        )
            # Retain final cards as data for “open the second one” follow-ups. No tool chain fragments.
            history = self.history.setdefault(device, [])
            history += [
                {"role": "user", "content": text},
                {"role": "assistant", "content": history_context(answer, cards)},
            ]
            self.history[device] = history[-8:]
            await self.finish(
                device,
                {
                    "type": "cmd.result",
                    "task_id": task_id,
                    "text": answer,
                    "cards": cards,
                    "speech": answer[:600],
                    "ok": True,
                    "metrics": {
                        "agent_ms": round((time.perf_counter() - started) * 1000),
                        "groq_calls": request_calls.get(),
                        "path": path,
                    },
                },
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # Never emit API response bodies, environment or traceback to a phone.
            message = (
                str(exc)
                if isinstance(exc, (ValueError, PermissionError, RuntimeError, FileNotFoundError))
                else f"{type(exc).__name__}: action failed. Check the local agent."
            )
            self.store.log(device, "command.error", {"task_id": task_id, "error": message[:1000]})
            await self.finish(device, {"type": "cmd.result", "task_id": task_id, "text": message[:1000], "ok": False})

    async def timed_run(self, device, payload):
        payload = {**payload, "task_id": str(payload.get("task_id") or uuid.uuid4())[:80]}
        try:
            await asyncio.wait_for(self.run(device, payload), self.config.task_timeout)
        except TimeoutError:
            self.store.log(device, "command.timeout", {"task_id": payload["task_id"]})
            await self.finish(
                device,
                {
                    "type": "cmd.result",
                    "task_id": payload.get("task_id"),
                    "text": "Task time budget reached.",
                    "ok": False,
                },
            )
        except asyncio.CancelledError:
            self.store.log(device, "command.cancelled", {"task_id": payload["task_id"]})
            await self.finish(
                device,
                {
                    "type": "cmd.result",
                    "task_id": payload["task_id"],
                    "text": "Task cancelled. Already completed actions are not undone.",
                    "ok": False,
                },
            )
            raise
        finally:
            if self.tasks.get(device) is asyncio.current_task():
                self.tasks.pop(device, None)

    async def disconnect(self):
        tasks = list(self.tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def close(self):
        tasks = list(self.tasks.values()) + list(self.background)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
