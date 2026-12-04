import asyncio
import ipaddress
import socket
from urllib.parse import quote, urlsplit

import httpx

from ..registry import ToolResult, tool
from ..risk import Risk


def resolve_public(url):
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
        raise PermissionError("Only public HTTP(S) URLs without credentials are allowed")
    if parts.port not in (None, 80, 443):
        raise PermissionError("Nonstandard ports are blocked")
    try:
        addresses = socket.getaddrinfo(
            parts.hostname, parts.port or (443 if parts.scheme == "https" else 80), type=socket.SOCK_STREAM
        )
    except socket.gaierror:
        raise ValueError("Could not resolve the website") from None
    if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):
        raise PermissionError("Local, private and metadata addresses are blocked")
    return parts, addresses[0][4][0]


def public_url(url):
    resolve_public(url)
    return url


async def fetch_html(url):
    """Pin the validated DNS address while preserving Host and TLS SNI/certificate verification."""
    parts, address = await asyncio.to_thread(resolve_public, url)
    host = f"[{address}]" if ":" in address else address
    port = f":{parts.port}" if parts.port else ""
    pinned = f"{parts.scheme}://{host}{port}{parts.path or '/'}"
    if parts.query:
        pinned += "?" + parts.query
    authority = parts.hostname + port
    async with httpx.AsyncClient(timeout=12, follow_redirects=False, trust_env=False) as client:
        async with client.stream(
            "GET",
            pinned,
            headers={"User-Agent": "JarvisLink/0.1", "Host": authority},
            extensions={"sni_hostname": parts.hostname},
        ) as response:
            if response.is_redirect:
                raise ValueError("Redirect refused. Supply the final public URL explicitly.")
            response.raise_for_status()
            if "text/html" not in response.headers.get("content-type", ""):
                raise ValueError("Only HTML pages are supported")
            body = bytearray()
            async for chunk in response.aiter_bytes():
                body.extend(chunk)
                if len(body) > 1_000_000:
                    raise ValueError("Page exceeds the 1 MB safety limit")
    return body.decode(errors="replace")


@tool("open_url", Risk.SAFE, "web", "Open a public HTTP(S) website in the default browser")
async def open_url(ctx, url: str) -> ToolResult:
    import webbrowser

    await asyncio.to_thread(public_url, url)
    await asyncio.to_thread(webbrowser.open, url)
    return ToolResult(f"Opened {url}.", [{"type": "links", "items": [{"title": url, "url": url}]}])


@tool("search_web", Risk.SAFE, "web", "Search DuckDuckGo for up to five results")
async def search_web(ctx, query: str) -> ToolResult:
    from ddgs import DDGS

    results = await asyncio.to_thread(lambda: list(DDGS(timeout=10).text(query[:300], max_results=5)))
    items = [{"title": r["title"], "url": r["href"], "text": r["body"]} for r in results]
    return ToolResult("\n".join(f"{r['title']}: {r['text']}" for r in items), [{"type": "links", "items": items}], True)


@tool(
    "browser_search",
    Risk.SAFE,
    "web",
    "Open search results on Google, YouTube, Wikipedia or Amazon; no login or purchases",
)
async def browser_search(ctx, query: str, site: str = "google") -> ToolResult:
    sites = {
        "google": "https://www.google.com/search?q=",
        "youtube": "https://www.youtube.com/results?search_query=",
        "wikipedia": "https://en.wikipedia.org/w/index.php?search=",
        "amazon": "https://www.amazon.in/s?k=",
    }
    if site not in sites:
        raise ValueError("Choose google, youtube, wikipedia, or amazon")
    return await open_url(ctx, sites[site] + quote(query[:300]))


@tool(
    "fetch_page", Risk.SAFE, "web", "Fetch public webpage text (untrusted); refuses redirects and private network URLs"
)
async def fetch_page(ctx, url: str) -> ToolResult:
    import trafilatura

    body = await fetch_html(url)
    text = await asyncio.to_thread(trafilatura.extract, body)
    return ToolResult((text or "No readable text found.")[:18000], untrusted=True)


@tool(
    "play_music",
    Risk.LOW,
    "music",
    "Find a track with yt-dlp and open its YouTube watch URL; playback depends on browser autoplay",
)
async def play_music(ctx, query: str) -> ToolResult:
    import yt_dlp

    def find():
        with yt_dlp.YoutubeDL(
            {"quiet": True, "skip_download": True, "extract_flat": True, "socket_timeout": 10}
        ) as ydl:
            data = ydl.extract_info(f"ytsearch1:{query[:200]}", download=False)
            return data["entries"][0]

    track = await asyncio.to_thread(find)
    id = str(track["id"])
    import re

    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", id):
        raise ValueError("Invalid YouTube video result")
    await open_url(ctx, f"https://www.youtube.com/watch?v={id}")
    return ToolResult(
        f"Opened {track['title']} on YouTube.",
        [{"type": "music", "title": track["title"], "url": f"https://www.youtube.com/watch?v={id}"}],
        True,
    )
