import asyncio
import base64

from ..registry import ToolResult, tool
from ..risk import Risk


def capture():
    from io import BytesIO

    import mss
    from PIL import Image

    with mss.mss() as sct:
        shot = sct.grab(sct.monitors[1])
        image = Image.frombytes("RGB", shot.size, shot.rgb)
        image.thumbnail((1280, 960))
        out = BytesIO()
        image.save(out, format="JPEG", quality=65)
        return base64.b64encode(out.getvalue()).decode()


@tool(
    "screenshot",
    Risk.CONFIRM,
    "screen",
    "Capture the primary display and send it to this phone; may reveal private information",
)
async def screenshot(ctx) -> ToolResult:
    data = await asyncio.to_thread(capture)
    return ToolResult(
        "Primary display captured.",
        [{"type": "image", "src": f"data:image/jpeg;base64,{data}", "title": "Laptop display"}],
        True,
    )


@tool(
    "describe_screen",
    Risk.CONFIRM,
    "screen",
    "Capture the display and send it to Groq vision for the requested analysis",
)
async def describe_screen(ctx, question: str = "Describe the screen briefly.") -> ToolResult:
    data = await asyncio.to_thread(capture)
    result = await ctx.brain.vision(question[:1000], data)
    return ToolResult(result, untrusted=True)
