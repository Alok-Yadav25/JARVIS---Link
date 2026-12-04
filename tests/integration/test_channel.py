import asyncio
import json
import os
import socket

import uvicorn
from cryptography.hazmat.primitives.asymmetric import ec
from jarvis.config import Config
from jarvis.connection import Agent
from jarvis.crypto import Identity, Session, b64, derive, public_bytes, sas, verify
from jarvis.store import Store
from websockets.asyncio.client import connect

from apps.relay.app.main import create_app


async def receive(ws, kind):
    while True:
        msg = json.loads(await asyncio.wait_for(ws.recv(), 8))
        if msg.get("type") == kind or kind == "encrypted" and "ct" in msg:
            return msg


async def test_real_websocket_pair_command_approval_panic_and_revoke(tmp_path):
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(), log_level="error"))
    serving = asyncio.create_task(server.serve(sockets=[sock]))
    while not server.started:
        await asyncio.sleep(0.01)
    store = Store(tmp_path / "state.db")
    codes = asyncio.Queue()
    confirmations = []

    async def consent(offer, number):
        confirmations.append(number)
        return True  # TEST ONLY: explicit consent callback on temporary laptop identity.

    agent = Agent(
        Config(relay_url=f"ws://127.0.0.1:{port}/ws", allowed_roots=[str(tmp_path)]),
        store,
        Identity(),
        consent,
        True,
        codes.put,
    )
    agent_task = asyncio.create_task(agent.run())
    try:
        code = await asyncio.wait_for(codes.get(), 8)
        phone = Identity(role="phone")
        async with connect(f"ws://127.0.0.1:{port}/ws") as ws:
            challenge = await receive(ws, "relay.challenge")
            await ws.send(
                json.dumps(
                    phone.control(
                        "register", pub=phone.pub, role="phone", name="Test Phone", challenge=challenge["challenge"]
                    )
                )
            )
            await receive(ws, "relay.ready")
            await ws.send(json.dumps(phone.control("pair.join", code=code)))
            peer = await receive(ws, "pair.peer")
            assert sas(phone.pub, peer["pub"], code) == sas(agent.identity.pub, phone.pub, code)
            # Relay routing info alone does not establish trust.
            assert not store.trusted(phone.id)
            await ws.send(json.dumps(phone.control("pair.approve", peer["peer"], code=code, approved=True)))
            accepted = await receive(ws, "pair.accept")
            verify(peer["pub"], accepted)
            assert store.trusted(phone.id)
            ephemeral = ec.generate_private_key(ec.SECP256R1())
            hello = phone.control(
                "session.hello", peer["peer"], eph=b64(public_bytes(ephemeral.public_key())), nonce=b64(os.urandom(32))
            )
            await ws.send(json.dumps(hello))
            accept = await receive(ws, "session.accept")
            session = Session(
                phone, peer["peer"], peer["pub"], hello["id"], derive(ephemeral, accept["eph"], hello, accept), True
            )
            assert session.open(await receive(ws, "encrypted"))["type"] == "session.ready"

            async def send(payload):
                packet = session.seal(payload)
                await ws.send(json.dumps(packet))
                return packet

            async def result(kind):
                while True:
                    value = session.open(await receive(ws, "encrypted"))
                    if value["type"] == kind:
                        return value

            packet = await send({"type": "cmd.request", "task_id": "status", "text": "system status"})
            response = await result("cmd.result")
            assert response["ok"] and "OS:" in response["text"]
            await ws.send(json.dumps(packet))
            await asyncio.sleep(0.03)
            assert len([r for r in store.logs() if r["event"] == "command"]) == 1
            await send({"type": "cmd.request", "task_id": "approve", "text": "shutdown"})
            approval = await result("cmd.confirm_required")
            assert approval["action"] == {"tool": "power", "arguments": {"action": "shutdown"}, "risk": 2}
            await send(
                {
                    "type": "cmd.confirm_response",
                    "task_id": "approve",
                    "approval_id": approval["approval_id"],
                    "approved": False,
                }
            )
            assert not (await result("cmd.result"))["ok"]
            await send({"type": "panic"})
            assert (await result("event.paused"))["paused"]
            await send({"type": "cmd.request", "task_id": "paused", "text": "system status"})
            assert "paused" in (await result("cmd.result"))["text"]
            await send({"type": "device.revoke"})
            await result("device.revoked")
            assert store.trusted(phone.id) is None
    finally:
        agent_task.cancel()
        await asyncio.gather(agent_task, return_exceptions=True)
        server.should_exit = True
        await serving
        sock.close()
