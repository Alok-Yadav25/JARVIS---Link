"""Opaque laptop relay and isolated, authenticated cloud AI API."""

import base64
import hashlib
import json
import logging
import os
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from .cloud import CloudBoundary, install_cloud
from .pairing import Pairing
from .ratelimit import RateLimiter

MAX_BYTES = 2_000_000


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def verify(pub, msg):
    raw = base64.b64decode(msg["sig"], validate=True)
    if len(raw) != 64:
        raise ValueError("Invalid signature")
    key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), base64.b64decode(pub, validate=True))
    key.verify(
        encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")),
        canonical({k: v for k, v in msg.items() if k != "sig"}),
        ec.ECDSA(hashes.SHA256()),
    )


@dataclass
class Peer:
    ws: WebSocket
    pub: str
    role: str
    name: str


def create_app():
    peers: dict[str, Peer] = {}
    pairing = Pairing()
    joins = RateLimiter(5, 120)
    connects = RateLimiter(30, 60)
    messages = RateLimiter(120, 60)
    seen = {}

    @asynccontextmanager
    async def lifespan(app):
        yield
        for peer in list(peers.values()):
            await peer.ws.close(code=1001)
        peers.clear()

    app = FastAPI(title="JARVIS Link Relay", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.state.peers = peers
    app.state.pairing = pairing

    @app.get("/health")
    async def health():
        return {"ok": True, "protocol": 1}

    async def send(target, data):
        peer = peers.get(target)
        if peer:
            try:
                await peer.ws.send_json(data)
                return True
            except (RuntimeError, WebSocketDisconnect):
                return False
        return False

    @app.websocket("/ws")
    async def websocket(ws: WebSocket):
        ip = ws.client.host if ws.client else "unknown"
        origins = {
            v.strip() for v in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        }
        origin = ws.headers.get("origin")
        # Native clients have no Origin; browsers must exactly match a configured origin.
        if (
            (origin and origin not in origins)
            or not connects.allow(ip)
            or len(peers) >= int(os.getenv("MAX_CONNECTIONS", "200"))
        ):
            await ws.close(code=1008)
            return
        await ws.accept()
        id = None
        try:
            import asyncio

            challenge = secrets.token_urlsafe(32)
            await ws.send_json({"type": "relay.challenge", "challenge": challenge})
            raw = await asyncio.wait_for(ws.receive_text(), 15)
            if len(raw) > 8192:
                raise ValueError("Registration too large")
            reg = json.loads(raw)
            pub, role = reg["pub"], reg["role"]
            if role not in ("phone", "laptop") or reg["type"] != "register" or reg["challenge"] != challenge:
                raise ValueError("Invalid registration")
            verify(pub, reg)
            digest = (
                base64.b32encode(hashlib.sha256(base64.b64decode(pub, validate=True)).digest()).decode().lower()[:10]
            )
            id = ("lp_" if role == "laptop" else "ph_") + digest
            if reg["from"] != id or abs(time.time() - reg["ts"]) > 60 or id in peers:
                raise ValueError("Identity in use or invalid")
            peers[id] = Peer(ws, pub, role, str(reg.get("name", role))[:80])
            await ws.send_json({"type": "relay.ready", "device_id": id})
            while True:
                raw = await ws.receive_text()
                if len(raw.encode()) > MAX_BYTES or not messages.allow(id):
                    raise ValueError("Message or rate limit exceeded")
                msg = json.loads(raw)
                if msg.get("from") != id or msg.get("v") != 1:
                    raise ValueError("Invalid sender")
                # Authenticates the route, not the command. Ciphertexts remain opaque.
                verify(pub, msg)
                if abs(time.time() - msg["ts"]) > 60:
                    raise ValueError("Stale message")
                kind = msg.get("type")
                if kind == "ping":
                    await ws.send_json({"type": "relay.pong"})
                    continue
                if kind in ("pair.open", "pair.join"):
                    now = time.monotonic()
                    seen_copy = {k: t for k, t in seen.items() if now - t < 120}
                    seen.clear()
                    seen.update(seen_copy)
                    if msg["id"] in seen:
                        raise ValueError("Replayed control")
                    seen[msg["id"]] = now
                if kind == "pair.open" and role == "laptop":
                    code = pairing.create(id)
                    await ws.send_json({"type": "pair.code", "code": code, "expires_in": 120})
                elif kind == "pair.join" and role == "phone":
                    if not joins.allow(ip):
                        await ws.send_json({"type": "relay.error", "message": "Five attempts used. Wait two minutes."})
                        continue
                    try:
                        code = str(msg["code"]).replace("-", "").replace(" ", "").upper()
                        pair = pairing.join(code, id)
                        laptop = peers.get(pair.laptop)
                        if not laptop:
                            raise ValueError("Laptop is offline")
                        await ws.send_json(
                            {
                                "type": "pair.peer",
                                "code": code,
                                "peer": pair.laptop,
                                "pub": laptop.pub,
                                "name": laptop.name,
                            }
                        )
                        await send(
                            pair.laptop,
                            {"type": "pair.offer", "code": code, "peer": id, "pub": pub, "name": peers[id].name},
                        )
                    except ValueError as error:
                        await ws.send_json({"type": "relay.error", "message": str(error)})
                elif kind in ("pair.approve", "pair.accept", "session.hello", "session.accept") or "ct" in msg:
                    if not await send(msg.get("to"), msg):
                        await ws.send_json({"type": "relay.unavailable", "peer": msg.get("to")})
                else:
                    await ws.send_json({"type": "relay.error", "message": "Unknown protocol message"})
        except (WebSocketDisconnect, RuntimeError):
            pass
        except Exception as error:
            logging.getLogger("uvicorn.error").warning("Relay rejected protocol message (%s)", type(error).__name__)
            try:
                await ws.close(code=1008, reason="Protocol violation")
            except RuntimeError:
                pass
        finally:
            if id and peers.get(id) and peers[id].ws is ws:
                peers.pop(id, None)

    site = install_cloud(app)
    app.add_middleware(CloudBoundary, site=site)

    @app.middleware("http")
    async def security_headers(request, call_next):
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "font-src 'self'; img-src 'self' data:; connect-src 'self' wss: ws://127.0.0.1:8000 ws://localhost:8000; "
            "media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; "
            "base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
        )
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Permissions-Policy"] = "microphone=(self), camera=(self), geolocation=()"
        if site.startswith("https://"):
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if request.url.path.startswith("/api"):
            response.headers["Cache-Control"] = "no-store"
        return response

    static = os.getenv("PHONE_DIST")
    if static:
        from fastapi.staticfiles import StaticFiles

        app.mount("/", StaticFiles(directory=static, html=True), name="phone")
    return app


app = create_app()
