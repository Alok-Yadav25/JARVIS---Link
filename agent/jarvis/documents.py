"""Bounded document parsing in a killable child process, with JSON-only IPC."""

import asyncio
import json
import multiprocessing
import sys
import time
import zipfile

MAX_IPC_BYTES = 256000


def check_docx_archive(path):
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        if len(entries) > 2048 or sum(entry.file_size for entry in entries) > 32_000_000:
            raise ValueError("DOCX expands beyond the 32 MB / 2048-entry limit")
        if any(entry.flag_bits & 1 for entry in entries):
            raise ValueError("Encrypted DOCX files are not supported")


def _worker(channel, path, kind, page):
    try:
        if sys.platform == "linux":
            import resource

            resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
            resource.setrlimit(resource.RLIMIT_CPU, (10, 10))
        if kind == "pdf":
            from pypdf import PdfReader

            reader = PdfReader(path)
            if reader.is_encrypted:
                result = {"error": "Password-protected PDF is not supported"}
            elif page < 0 or page > len(reader.pages):
                result = {"error": "Page is outside this document"}
            else:
                indices = [page - 1] if page else range(min(12, len(reader.pages)))
                result = {
                    "pages": [{"page": i + 1, "text": (reader.pages[i].extract_text() or "")[:5000]} for i in indices]
                }
        elif kind == "docx":
            check_docx_archive(path)
            from docx import Document

            result = {"text": "\n".join(p.text for p in Document(path).paragraphs)[:24000]}
        else:
            raise ValueError("Unsupported parser")
        encoded = json.dumps(result, ensure_ascii=False).encode("utf-8")
        if len(encoded) > MAX_IPC_BYTES:
            raise ValueError("Parser output limit exceeded")
        channel.send_bytes(encoded)
    except Exception:
        channel.send_bytes(
            b'{"error":"Document could not be parsed safely. It may be malformed or exceed resource limits."}'
        )
    finally:
        channel.close()


async def parse_document(path, kind, page=0, timeout=15):
    context = multiprocessing.get_context("spawn")
    receiver, sender = context.Pipe(duplex=False)
    process = context.Process(target=_worker, args=(sender, str(path), kind, page), daemon=True)
    try:
        process.start()
        sender.close()
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if receiver.poll():
                try:
                    value = json.loads(receiver.recv_bytes(MAX_IPC_BYTES).decode("utf-8"))
                except (EOFError, OSError, ValueError) as exc:
                    raise RuntimeError("Document parser stopped without a valid result.") from exc
                if not isinstance(value, dict) or not ("text" in value or "pages" in value or "error" in value):
                    raise RuntimeError("Invalid document parser result")
                if value.get("error"):
                    raise ValueError(str(value["error"])[:300])
                return value
            if not process.is_alive():
                raise RuntimeError("Document parser stopped. The document may exceed resource limits.")
            await asyncio.sleep(0.02)
        raise RuntimeError("Document parsing time limit reached; the parser was stopped.")
    finally:
        receiver.close()
        sender.close()
        if process.pid is not None:
            if process.is_alive():
                process.terminate()
            await asyncio.to_thread(process.join, 1)
            if process.is_alive():
                process.kill()
                await asyncio.to_thread(process.join, 1)
            process.close()
