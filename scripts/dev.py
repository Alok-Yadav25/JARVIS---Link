"""Start only the local relay and phone UI. No laptop actions and no deployment."""

import base64
import os
import secrets
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
python = ROOT / (".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python")
node = os.environ.get("JARVIS_NODE") or shutil.which("node")
vite = ROOT / "node_modules/vite/bin/vite.js"
if not python.exists() or not node or not vite.exists():
    sys.exit("Install dependencies first. See README.md → Run locally.")
if not os.environ.get("CLOUD_DATABASE_URL"):
    from jarvis.config import write_private

    local_cloud = ROOT / ".local-cloud"
    local_cloud.mkdir(exist_ok=True, mode=0o700)
    vault_file = local_cloud / "vault.key"
    if not vault_file.exists():
        write_private(vault_file, base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())
    os.environ["CLOUD_DATABASE_URL"] = "sqlite:///" + str(local_cloud / "accounts.sqlite")
    os.environ["CLOUD_VAULT_KEY"] = vault_file.read_text().strip()
os.environ.setdefault("PUBLIC_SITE_URL", "http://127.0.0.1:5173")
processes = []
try:
    processes.append(
        subprocess.Popen(
            [
                str(python),
                "-m",
                "uvicorn",
                "apps.relay.app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000",
                "--ws-max-size",
                "2000000",
            ],
            cwd=ROOT,
        )
    )
    processes.append(
        subprocess.Popen([node, str(vite), "--host", "127.0.0.1", "--port", "5173"], cwd=ROOT / "apps/phone")
    )
    print(
        "\nJARVIS Link: http://127.0.0.1:5173\nRelay: ws://127.0.0.1:8000/ws\nPair a real laptop separately with: jarvis init, then jarvis pair.\nPress Ctrl+C to stop.\n",
        flush=True,
    )
    while all(p.poll() is None for p in processes):
        time.sleep(0.5)
except KeyboardInterrupt:
    pass
finally:
    for process in processes:
        if process.poll() is None:
            process.terminate()
    for process in processes:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
