import asyncio
import json
import os
import re
import time
from collections import deque

from cryptography.hazmat.primitives.asymmetric import ec
from rich.console import Console
from websockets.asyncio.client import connect

from .crypto import Session, b64, derive, device_id, fresh, public_bytes, sas, verify
from .executor import Executor
from .planner import Brain

console = Console()


class Agent:
    def __init__(
        self, config, store, identity, local_confirm=None, pairing=False, code_callback=None, pairing_page=False
    ):
        self.config, self.store, self.identity = config, store, identity
        self.local_confirm = local_confirm or self.ask_sas
        self.pairing = pairing
        self.pairing_page = pairing_page
        self.code_callback = code_callback
        self.ws = None
        self.sessions = {}
        self.offers = {}
        self.seen = {}
        self.rates = {}
        self.executor = Executor(config, store, Brain(config), self.send)
        self.ready = asyncio.Event()
        self.code = None
        self.offer_tasks = set()

    async def ask_sas(self, offer, digits):
        import unicodedata

        from prompt_toolkit import PromptSession
        from rich.markup import escape

        name = "".join(c for c in offer["name"] if not unicodedata.category(c).startswith("C"))[:80]
        console.print(f"\n[bold cyan]Pair with {escape(name)!r}[/] — comparison number: [bold yellow]{digits}[/]")
        answer = await PromptSession().prompt_async("Check this same number on your phone. Type MATCH to trust it: ")
        return answer.strip() == "MATCH"

    async def send_control(self, kind, to="", **fields):
        if self.ws:
            await self.ws.send(json.dumps(self.identity.control(kind, to, **fields)))

    async def send(self, peer, payload, *, final=False):
        session = self.sessions.get(peer)
        if session and self.ws and (final or self.store.trusted(peer, self.config.trust_expiry_days)):
            if len(json.dumps(payload, ensure_ascii=False).encode("utf-8")) > 1_000_000:
                payload = {
                    "type": "cmd.result" if payload.get("task_id") else "event.notify",
                    "task_id": payload.get("task_id"),
                    "ok": False,
                    "text": "Result exceeds the transfer limit. Request fewer items or export locally.",
                }
            await self.ws.send(json.dumps(session.seal(payload)))
            return True
        return False

    async def local_offer(self, offer):
        try:
            digits = sas(self.identity.pub, offer["pub"], offer["code"])
            offer["local"] = await asyncio.wait_for(
                self.local_confirm(offer, digits), max(1, offer["expires"] - time.monotonic())
            )
            await self.finish_pair(offer)
        except (TimeoutError, EOFError):
            self.offers.pop(offer["peer"], None)

    async def finish_pair(self, offer):
        if offer.get("local") and offer.get("remote") and offer["expires"] > time.monotonic():
            self.store.trust(offer["peer"], offer["pub"], offer["name"])
            self.store.log(offer["peer"], "paired", {"name": offer["name"]})
            await self.send_control(
                "pair.accept", offer["peer"], code=offer["code"], pub=self.identity.pub, name=self.config.name
            )
            self.offers.pop(offer["peer"], None)
            console.print("[green]Phone trusted. Encrypted commands enabled.[/]")

    async def handle(self, msg):
        kind = msg.get("type")
        if kind == "relay.unavailable":
            peer = msg.get("peer")
            self.sessions.pop(peer, None)
            self.executor.cancel(peer)
            return
        if kind == "relay.challenge":
            await self.send_control(
                "register", pub=self.identity.pub, role="laptop", name=self.config.name, challenge=msg["challenge"]
            )
        elif kind == "relay.ready":
            self.ready.set()
            console.print(f"[cyan]Relay connected[/] · {self.identity.id}")
            if self.pairing:
                await self.send_control("pair.open")
        elif kind == "pair.code":
            self.code = msg["code"]
            ttl = min(120, max(1, int(msg.get("expires_in", 120))))
            self.code_expires = time.monotonic() + ttl
            console.print(f"\n[bold cyan]Pairing code: {self.code[:3]}-{self.code[3:]}[/] (expires in {ttl} seconds)")
            import qrcode

            from .pairing_link import make_pairing_link, render_pairing_page

            expires_at = int(time.time() + ttl)
            url = make_pairing_link(
                self.config.site_url,
                self.config.phone_relay_url or self.config.relay_url,
                self.code,
                self.identity.id,
                expires_at,
            )
            qr = qrcode.QRCode(border=1, error_correction=qrcode.constants.ERROR_CORRECT_L)
            qr.add_data(url)
            qr.print_ascii(invert=True)
            if self.pairing_page:
                page = render_pairing_page(url, self.config.name, expires_at, open_browser=True)
                console.print(f"Pairing QR page: {page}")
            if self.config.site_url.startswith(("http://localhost", "http://127.0.0.1", "http://[::1]")):
                console.print(
                    "[yellow]Local preview URL. For a phone, set --site-url to your HTTPS website and --phone-relay-url to its reachable WSS relay.[/]"
                )
            if self.code_callback:
                await self.code_callback(self.code)
        elif kind == "pair.offer":
            if msg.get("code") != self.code or time.monotonic() > getattr(self, "code_expires", 0):
                return
            if self.offers:
                return
            if device_id(msg["pub"], "phone") != msg["peer"]:
                return
            offer = {**msg, "expires": self.code_expires, "local": False, "remote": False}
            self.offers[msg["peer"]] = offer
            task = asyncio.create_task(self.local_offer(offer))
            self.offer_tasks.add(task)
            task.add_done_callback(self.offer_tasks.discard)
        elif kind == "pair.approve":
            offer = self.offers.get(msg.get("from"))
            if not offer:
                return
            verify(offer["pub"], msg)
            fresh(msg)
            if msg.get("to") == self.identity.id and msg.get("code") == offer["code"] and msg.get("approved") is True:
                offer["remote"] = True
                await self.finish_pair(offer)
        elif kind == "session.hello":
            trusted = self.store.trusted(msg.get("from"), self.config.trust_expiry_days)
            if not trusted or msg.get("to") != self.identity.id:
                return
            fresh(msg)
            verify(trusted["pub"], msg)
            now = time.monotonic()
            self.seen = {k: t for k, t in self.seen.items() if now - t < 120}
            if msg["id"] in self.seen:
                raise ValueError("Replayed handshake")
            self.seen[msg["id"]] = now
            ephemeral = ec.generate_private_key(ec.SECP256R1())
            accept = self.identity.control(
                "session.accept",
                msg["from"],
                sid=msg["id"],
                nonce=b64(os.urandom(32)),
                eph=b64(public_bytes(ephemeral.public_key())),
            )
            session = Session(
                self.identity, msg["from"], trusted["pub"], msg["id"], derive(ephemeral, msg["eph"], msg, accept)
            )
            self.sessions[msg["from"]] = session
            await self.ws.send(json.dumps(accept))
            await self.send(
                msg["from"],
                {
                    "type": "session.ready",
                    "name": self.config.name,
                    "paused": self.store.get("paused", False),
                    "allowed_roots": self.config.allowed_roots,
                    "tools": len(__import__("jarvis.registry", fromlist=["TOOLS"]).TOOLS),
                    "groq": self.executor.brain.status(),
                    "workspace_version": 1,
                },
            )
        elif "ct" in msg:
            peer = msg.get("from")
            if not self.store.trusted(peer, self.config.trust_expiry_days):
                self.sessions.pop(peer, None)
                return
            session = self.sessions.get(peer)
            if session:
                payload = session.open(msg)
                await self.dispatch(peer, payload)

    async def dispatch(self, peer, payload):
        kind = payload.get("type")
        if kind == "ping":
            await self.send(
                peer, {"type": "pong", "sent": payload.get("sent"), "paused": self.store.get("paused", False)}
            )
        elif kind == "panic":
            self.executor.panic(peer)
            await self.send(
                peer,
                {"type": "event.paused", "paused": True, "text": "All execution paused. Resume locally on the laptop."},
            )
        elif kind == "cmd.cancel":
            self.executor.cancel(peer)
        elif kind == "cmd.confirm_response":
            self.executor.confirm(peer, payload)
        elif kind == "cmd.request":
            request_id = payload.get("task_id")
            if not isinstance(request_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", request_id):
                await self.send(peer, {"type": "event.notify", "text": "Invalid command ID. Reconnect the phone app."})
                return
            now = time.monotonic()
            bucket = self.rates.setdefault(peer, deque())
            while bucket and now - bucket[0] > 60:
                bucket.popleft()
            if len(bucket) >= self.config.commands_per_minute or self.executor.tasks:
                self.store.log(peer, "command.rejected", {"task_id": request_id, "reason": "busy_or_rate_limited"})
                await self.send(
                    peer,
                    {
                        "type": "cmd.result",
                        "task_id": payload.get("task_id"),
                        "ok": False,
                        "text": "This laptop is busy or the command rate limit was reached. Wait or cancel the active task.",
                    },
                )
                return
            if not self.store.claim_request(peer, request_id):
                self.store.log(peer, "command.duplicate", {"task_id": request_id})
                await self.send(
                    peer,
                    {
                        "type": "cmd.result",
                        "task_id": request_id,
                        "ok": False,
                        "text": "This command ID was already accepted. Check the audit before retrying.",
                    },
                )
                return
            bucket.append(now)
            task = asyncio.create_task(self.executor.timed_run(peer, payload))
            self.executor.tasks[peer] = task
        elif kind == "audit.request":
            await self.send(
                peer,
                {"type": "audit.result", "items": self.store.logs(str(payload.get("search", "")), max_bytes=250000)},
            )
        elif kind in {"settings.cloud.connect", "settings.cloud.disconnect"}:
            from .cloud_connection import remove_connection, save_connection

            async def acknowledge(ok, message):
                request = payload.get("request_id")
                if isinstance(request, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,80}", request):
                    await self.send(
                        peer, {"type": "settings.cloud.result", "request_id": request, "ok": ok, "message": message}
                    )

            if self.executor.tasks:
                await acknowledge(False, "Finish the active task before changing AI connections.")
                await self.send(
                    peer, {"type": "event.notify", "text": "Finish the active task before changing AI connections."}
                )
                return
            try:
                if kind == "settings.cloud.connect":
                    value = save_connection(
                        self.config, str(payload.get("endpoint", "")), str(payload.get("token", "")), peer
                    )
                    await self.executor.brain.use_cloud(value)
                else:
                    remove_connection()
                    await self.executor.brain.use_cloud()
                self.store.log(peer, "ai.connection.changed", {"cloud": self.executor.brain.cloud})
                await self.send(peer, {"type": "settings.result", "groq": self.executor.brain.status()})
                await acknowledge(True, "Laptop AI connection updated.")
                await self.send(peer, {"type": "event.notify", "text": "Laptop AI connection updated."})
            except ValueError:
                await acknowledge(
                    False,
                    "AI connection rejected. Import this website’s setup profile on the laptop so its site_url matches.",
                )
                await self.send(
                    peer,
                    {
                        "type": "event.notify",
                        "text": "AI connection rejected. The website address must match this laptop’s configured site_url.",
                    },
                )
        elif kind == "settings.request":
            await self.send(
                peer,
                {
                    "type": "settings.result",
                    "allowed_roots": self.config.allowed_roots,
                    "memory": self.store.facts(),
                    "devices": self.store.devices(),
                    "daily_budget": self.config.daily_budget,
                    "groq": self.executor.brain.status(),
                    "workspace_version": 1,
                },
            )
        elif kind == "memory.delete":
            self.store.forget(str(payload.get("key", "")))
            await self.send(
                peer,
                {
                    "type": "settings.result",
                    "allowed_roots": self.config.allowed_roots,
                    "memory": self.store.facts(),
                    "devices": self.store.devices(),
                },
            )
        elif kind == "conversation.clear":
            if peer in self.executor.tasks:
                await self.send(
                    peer, {"type": "event.notify", "text": "Cancel or finish the active task before clearing context."}
                )
                return
            self.executor.history.pop(peer, None)
            self.executor.tainted.discard(peer)
            await self.send(peer, {"type": "event.notify", "text": "Conversation context cleared."})
        elif kind == "device.revoke":
            # Persist the authority change before network delivery, which can fail.
            self.store.revoke(peer)
            self.store.log(peer, "revoked", {})
            self.executor.cancel(peer)
            try:
                await self.send(peer, {"type": "device.revoked"}, final=True)
            finally:
                self.sessions.pop(peer, None)

    async def heartbeat(self):
        while True:
            await asyncio.sleep(15)
            await self.send_control("ping")
            for peer in list(self.sessions):
                if not self.store.trusted(peer, self.config.trust_expiry_days):
                    self.sessions.pop(peer, None)

    async def run(self):
        delay = 1
        try:
            while True:
                try:
                    async with connect(
                        self.config.relay_url, max_size=2_000_000, open_timeout=70, ping_interval=20, ping_timeout=20
                    ) as ws:
                        self.ws = ws
                        self.sessions.clear()
                        self.offers.clear()
                        self.ready.clear()
                        delay = 1
                        beat = asyncio.create_task(self.heartbeat())
                        try:
                            async for raw in ws:
                                try:
                                    await self.handle(json.loads(raw))
                                except Exception as exc:
                                    self.store.log("channel", "protocol.rejected", {"error": type(exc).__name__})
                        finally:
                            self.ws = None
                            await self.executor.disconnect()
                            beat.cancel()
                            await asyncio.gather(beat, return_exceptions=True)
                            pending_offers = list(self.offer_tasks)
                            for task in pending_offers:
                                task.cancel()
                            await asyncio.gather(*pending_offers, return_exceptions=True)
                except (OSError, TimeoutError, __import__("websockets").exceptions.WebSocketException) as exc:
                    console.print(f"[yellow]Relay unavailable ({type(exc).__name__}). Retrying in {delay}s…[/]")
                self.ws = None
                await asyncio.sleep(delay)
                delay = min(30, delay * 2)
        finally:
            self.ws = None
            for task in self.offer_tasks:
                task.cancel()
            await self.executor.close()
            await self.executor.brain.close()
