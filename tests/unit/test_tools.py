from unittest.mock import AsyncMock

import pytest
from jarvis.config import Config
from jarvis.executor import Context
from jarvis.store import Store
from jarvis.tools.files import open_file, read_text, search_files
from jarvis.tools.notes import create_note
from jarvis.tools.web import public_url


@pytest.fixture
def ctx(tmp_path):
    return Context(
        Config(allowed_roots=[str(tmp_path)]), Store(tmp_path / "state.db"), None, "test", AsyncMock(), set()
    )


async def test_file_search_read_and_note(ctx, tmp_path):
    path = tmp_path / "physics.txt"
    result = await create_note(ctx, str(path), "Chapter 1")
    assert path.read_text() == "Chapter 1"
    with pytest.raises(FileExistsError):
        await create_note(ctx, str(path), "overwrite")
    result = await search_files(ctx, "physics")
    assert result.cards[0]["items"][0]["name"] == "physics.txt"
    assert (await read_text(ctx, str(path))).untrusted


async def test_executable_open_blocked(ctx, tmp_path):
    for extension in (".exe", ".sh", ".app", ".desktop", ".lnk", ".command"):
        path = tmp_path / ("bad" + extension)
        path.touch()
        with pytest.raises(PermissionError):
            await open_file(ctx, str(path))


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc/passwd",
        "http://127.0.0.1",
        "http://169.254.169.254/",
        "http://[::1]/",
        "http://user:pass@example.com",
        "http://example.com:22",
    ],
)
def test_ssrf_private_and_nonhttp(url):
    with pytest.raises(PermissionError):
        public_url(url)


def test_fast_router_preserves_literal_text_case_and_punctuation():
    from jarvis.router import fast_route

    assert fast_route("Copy Hello World.").args == {"text": "Hello World."}
    assert fast_route("Find files MyNotes.PDF").args == {"query": "MyNotes.PDF"}
