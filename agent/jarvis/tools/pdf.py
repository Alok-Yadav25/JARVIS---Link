from ..documents import parse_document
from ..registry import ToolResult, tool
from ..risk import Risk


@tool(
    "read_pdf",
    Risk.SAFE,
    "files",
    "Read PDF pages with exact page citations; page is 1-based, zero means first 12 pages",
)
async def read_pdf(ctx, path: str, page: int = 0) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() != ".pdf" or target.stat().st_size > 20_000_000:
        raise ValueError("Choose a PDF under 20 MB")

    parsed = await parse_document(target, "pdf", page)
    pages = parsed["pages"]
    text = "\n".join(f"[Page {p['page']}] {p['text']}" for p in pages)[:24000]
    if not text.strip() or all(not p["text"].strip() for p in pages):
        text = "No selectable text found. This PDF needs OCR; OCR is not installed by default."
    return ToolResult(text, [{"type": "pdf", "title": target.name, "pages": pages}], True)


@tool("read_docx", Risk.SAFE, "files", "Read text from a DOCX document")
async def read_docx(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() != ".docx" or target.stat().st_size > 8_000_000:
        raise ValueError("Choose a DOCX under 8 MB")
    text = (await parse_document(target, "docx"))["text"]
    return ToolResult(text, [{"type": "document", "title": target.name, "text": text}], True)
