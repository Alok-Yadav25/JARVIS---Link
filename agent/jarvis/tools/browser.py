from ..registry import ToolResult, tool
from ..risk import Risk
from .web import fetch_html


@tool(
    "inspect_website",
    Risk.SAFE,
    "browser",
    "Read public website title and text in an isolated browser; scripts, remote subresources, login and purchases are disabled",
)
async def inspect_website(ctx, url: str) -> ToolResult:
    from playwright.async_api import async_playwright

    html = await fetch_html(url)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            page = await browser.new_page(java_script_enabled=False, service_workers="block", accept_downloads=False)
            # All network fetching goes through our DNS-pinned, bounded fetcher.
            await page.route("**/*", lambda route: route.abort())
            await page.set_content(html, wait_until="domcontentloaded", timeout=15000)
            title = await page.title()
            text = (await page.locator("body").inner_text())[:16000]
            return ToolResult(f"{title}\n{text}", untrusted=True)
        finally:
            await browser.close()
