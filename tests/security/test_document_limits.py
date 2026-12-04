import multiprocessing
import zipfile

import pytest
from jarvis.documents import check_docx_archive, parse_document


def test_docx_zip_bomb_rejected_before_xml_parsing(tmp_path):
    path = tmp_path / "bomb.docx"
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", b"x" * 33_000_000)
    assert path.stat().st_size < 100000
    with pytest.raises(ValueError, match="32 MB"):
        check_docx_archive(path)


async def test_parser_deadline_terminates_child(tmp_path):
    before = {p.pid for p in multiprocessing.active_children()}
    path = tmp_path / "invalid.pdf"
    path.write_bytes(b"not a pdf")
    with pytest.raises(RuntimeError, match="time limit"):
        await parse_document(path, "pdf", timeout=0)
    assert {p.pid for p in multiprocessing.active_children()} == before


async def test_malformed_document_does_not_crash_agent(tmp_path):
    path = tmp_path / "invalid.pdf"
    path.write_bytes(b"not a pdf")
    with pytest.raises(ValueError, match="safely"):
        await parse_document(path, "pdf")
