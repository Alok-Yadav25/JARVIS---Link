"""Disposable integration fixture. NEVER use this consent callback with a real agent."""

import asyncio
import base64
import io
import json
import os
import re
import shutil
import tempfile
from pathlib import Path

import uvicorn
from jarvis.config import Config
from jarvis.connection import Agent
from jarvis.crypto import Identity
from jarvis.store import Store

from apps.relay.app.main import create_app


async def main():
    os.environ["ALLOWED_ORIGINS"] = "http://127.0.0.1:5174"
    root = Path(tempfile.mkdtemp(prefix="jarvis-test-"))
    (root / "welcome.txt").write_text("A disposable test document.")
    os.environ["JARVIS_HOME"] = str(root / "agent")
    runtime = Path("test-results/stack.json")
    runtime.parent.mkdir(exist_ok=True)
    import secrets

    import httpx

    os.environ["CLOUD_DATABASE_URL"] = "sqlite:///" + str(root / "cloud.sqlite")
    os.environ["CLOUD_VAULT_KEY"] = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode()
    os.environ["PUBLIC_SITE_URL"] = "http://127.0.0.1:5174"
    app = create_app()

    def mock_groq(request):
        if not request.headers.get("authorization", "").startswith("Bearer gsk_test_"):
            return httpx.Response(401, json={"error": "Test fixture accepts only mock credentials"})
        if request.url.path.endswith("/models"):
            return httpx.Response(200, json={"data": [{"id": "openai/gpt-oss-120b"}, {"id": "openai/gpt-oss-20b"}]})
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": "Mocked cloud response for browser testing. Source: https://example.com/research"
                        }
                    }
                ]
            },
        )

    app.state.groq_transport = httpx.MockTransport(mock_groq)
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8001, log_level="warning"))
    serving = asyncio.create_task(server.serve())
    while not server.started:
        await asyncio.sleep(0.05)

    async def code(code):
        import time

        from jarvis.pairing_link import make_pairing_link, render_pairing_page
        from PIL import Image

        expires = int(time.time() + 120)
        url = make_pairing_link("http://127.0.0.1:5174", "ws://127.0.0.1:8001/ws", code, agent.identity.id, expires)
        page = render_pairing_page(url, "Integration Laptop", expires)
        png = re.search(r"data:image/png;base64,([A-Za-z0-9+/=]+)", page.read_text()).group(1)
        image = Image.open(io.BytesIO(base64.b64decode(png))).convert("L")
        runtime.write_text(
            json.dumps(
                {
                    "code": code,
                    "root": str(root),
                    "pairing_url": url,
                    "laptop": agent.identity.id,
                    "qr_width": image.width,
                    "qr_height": image.height,
                    "qr_luminance": base64.b64encode(image.tobytes()).decode(),
                }
            )
        )

    async def consent(offer, number):
        await asyncio.sleep(0.15)
        return True  # Test identities and temporary file root only.

    agent = Agent(
        Config(
            name="Integration Laptop",
            site_url="http://127.0.0.1:5174",
            relay_url="ws://127.0.0.1:8001/ws",
            allowed_roots=[str(root)],
        ),
        Store(root / "state.db"),
        Identity(),
        consent,
        True,
        code,
    )
    task = asyncio.create_task(agent.run())
    try:
        await serving
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
