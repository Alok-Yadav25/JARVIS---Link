import asyncio
import getpass
import json
from pathlib import Path

import typer
import yaml
from rich.console import Console
from rich.table import Table

from .config import Config, home, load, write_private
from .crypto import Identity
from .store import Store

app = typer.Typer(no_args_is_help=True, help="JARVIS Link — your laptop, securely connected.")
console = Console()
groq_app = typer.Typer(no_args_is_help=True, help="Configure and check Groq locally; secrets never go to the phone.")
app.add_typer(groq_app, name="groq")


def save_groq_key(key):
    import re

    if not re.fullmatch(r"gsk_[A-Za-z0-9_]{12,}", key):
        raise typer.BadParameter("Unexpected Groq key format; paste the key from Groq Console locally.")
    env = home() / ".env"
    previous = env.read_text(encoding="utf-8") if env.exists() else ""
    lines = [line for line in previous.splitlines() if not re.match(r"^\s*(?:export\s+)?GROQ_API_KEY\s*=", line)]
    write_private(env, "\n".join([*lines, "GROQ_API_KEY=" + key]) + "\n")


@groq_app.command("configure")
def configure_groq():
    """Store a key with hidden local input. Restart a running agent afterward."""
    key = getpass.getpass("Groq API key (hidden; blank cancels): ").strip()
    if not key:
        console.print("No changes made.")
        return
    save_groq_key(key)
    console.print("Groq key saved locally. Run jarvis groq check, then restart jarvis run or jarvis pair.")


@groq_app.command("check")
def check_groq(json_output: bool = typer.Option(False, "--json")):
    """Verify account/model access without sending documents or generating a completion."""
    from .planner import Brain

    async def verify_models():
        brain = Brain(load())
        try:
            return await brain.check_models()
        finally:
            await brain.close()

    try:
        report = asyncio.run(verify_models())
    except RuntimeError as exc:
        typer.echo(json.dumps({"ok": False, "message": str(exc)}) if json_output else str(exc))
        raise typer.Exit(1) from None
    if json_output:
        typer.echo(json.dumps({"ok": all(item["available"] for item in report.values()), "models": report}))
    else:
        table = Table("Role", "Configured model", "Available to this key")
        for role, item in report.items():
            table.add_row(role, item["model"], "yes" if item["available"] else "no")
        console.print(table)
    if not all(item["available"] for item in report.values()):
        raise typer.Exit(1)


def state():
    return Store(home() / "state.sqlite3")


@app.command()
def init():
    """Create local config, identity and .env. Secrets never go to the relay."""
    folder = home()
    file = folder / "config.yaml"
    config = load()
    config.name = typer.prompt("Laptop name", default=config.name)
    config.relay_url = typer.prompt("Laptop relay WebSocket URL", default=config.relay_url)
    config.site_url = typer.prompt("Website URL (HTTPS for a real phone)", default=config.site_url)
    public_relay = typer.prompt("Phone relay URL (blank uses laptop relay)", default=config.phone_relay_url or "")
    config.phone_relay_url = public_relay.strip() or None
    roots = typer.prompt("Allowed folders (separate with |)", default="|".join(config.allowed_roots))
    config.allowed_roots = [str(Path(p.strip()).expanduser().resolve()) for p in roots.split("|") if p.strip()]
    config = Config.model_validate(config.model_dump())
    write_private(file, yaml.safe_dump(config.model_dump(), allow_unicode=True, sort_keys=False))
    key = getpass.getpass("Groq API key (leave blank to keep existing or use fast commands): ").strip()
    if key:
        save_groq_key(key)
    identity = Identity.load(folder / "identity.pem")
    console.print(f"[green]Ready[/] · {identity.id}\nLocal configuration: {folder}")


@app.command()
def setup(
    profile: Path = typer.Option(..., "--profile", exists=True, file_okay=True, dir_okay=False, resolve_path=True),
    pair_now: bool = typer.Option(True, "--pair/--no-pair"),
):
    """Import the website setup profile, choose folders locally, and show the pairing QR. No API key prompt."""
    from .setup_profile import configure_profile, read_profile

    try:
        imported = read_profile(profile)
        config = load()
        console.print(f"Website: {imported.site_url}\nRelay: {imported.relay_url}", markup=False)
        typer.confirm("Do you trust this website and want to connect this laptop?", default=False, abort=True)
        defaults = "|".join(p for p in config.allowed_roots if Path(p).is_dir())
        roots = typer.prompt("Folders this website may access (separate with |)", default=defaults or None)
        updated = configure_profile(config, imported, roots)
        Identity.load(home() / "identity.pem")
        write_private(home() / "config.yaml", yaml.safe_dump(updated.model_dump(), allow_unicode=True, sort_keys=False))
    except (ValueError, OSError) as error:
        raise typer.BadParameter(
            "Check the setup profile and choose existing folders. No settings were saved."
        ) from error
    console.print("Website configured. Save your Groq key in the website, pair, then choose Connect laptop AI.")
    if pair_now:
        start(pairing=True, show_qr=True)


def desktop_hooks(agent):
    loop = asyncio.get_running_loop()

    def panic():
        loop.call_soon_threadsafe(agent.executor.panic, "local-hotkey")

    try:
        from pynput import keyboard

        listener = keyboard.GlobalHotKeys({"<ctrl>+<alt>+p": panic})
        listener.start()
    except Exception:
        console.print("[yellow]Global hotkey unavailable. Use the tray or jarvis panic in a second terminal.[/]")
        listener = None
    return listener


def start(pairing=False, tray=False, site_url=None, phone_relay_url=None, show_qr=False):
    from .connection import Agent

    async def main():
        store = state()
        config = load()
        config = Config.model_validate(
            {
                **config.model_dump(),
                **({"site_url": site_url} if site_url else {}),
                **({"phone_relay_url": phone_relay_url} if phone_relay_url else {}),
            }
        )
        from .plugins import load_plugins
        from .registry import load_tools

        load_tools()
        load_plugins(home() / "plugins", config.plugins)
        agent = Agent(config, store, Identity.load(home() / "identity.pem"), pairing=pairing, pairing_page=show_qr)
        listener = desktop_hooks(agent)
        icon = None
        if tray:
            try:
                import pystray
                from PIL import Image, ImageDraw

                image = Image.new("RGB", (64, 64), "#07090F")
                ImageDraw.Draw(image).ellipse((12, 12, 52, 52), outline="#3DE0FF", width=4)
                loop = asyncio.get_running_loop()

                def toggle(*args):
                    def change():
                        if store.get("paused", False):
                            store.set("paused", False)
                        else:
                            agent.executor.panic("local-tray")

                    loop.call_soon_threadsafe(change)

                icon = pystray.Icon(
                    "jarvis-link", image, "JARVIS Link", pystray.Menu(pystray.MenuItem("Pause / resume", toggle))
                )
                import threading

                threading.Thread(target=icon.run, daemon=True).start()
            except Exception as exc:
                console.print(f"[yellow]Tray unavailable: {type(exc).__name__}[/]")
        console.print("[bold cyan]JARVIS LINK[/] · outbound connection only · Ctrl+C to stop")
        try:
            await agent.run()
        finally:
            if listener:
                listener.stop()
            if icon:
                icon.stop()

    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        console.print("\nAgent stopped.")


@app.command()
def run(tray: bool = False):
    """Connect trusted phones. --tray enables the optional system tray."""
    start(tray=tray)


@app.command()
def pair(
    site_url: str | None = None,
    phone_relay_url: str | None = None,
    show_qr: bool = typer.Option(True, "--show-qr/--no-show-qr"),
):
    """Open an expiring website/pairing QR on this laptop; compare SAS before trusting."""
    start(pairing=True, site_url=site_url, phone_relay_url=phone_relay_url, show_qr=show_qr)


@app.command()
def panic():
    """Persistently stop execution; running agents observe this before each step."""
    store = state()
    store.set("paused", True)
    store.log("local", "panic", {"paused": True})
    console.print("[red]Execution paused. Use jarvis resume locally to re-enable.[/]")


@app.command()
def resume():
    """Locally re-enable execution after a panic."""
    store = state()
    store.set("paused", False)
    store.log("local", "resumed", {"paused": False})
    console.print("[green]Execution enabled.[/]")


@app.command()
def devices():
    """List trusted phone IDs for local revocation."""
    console.print(state().devices())


@app.command()
def revoke(device: str):
    """Immediately remove a phone from the laptop authority's trust database."""
    store = state()
    store.revoke(device)
    store.log("local", "revoked", {"device": device})
    console.print("Device revoked. Its next command will be rejected.")


@app.command()
def tools():
    """List typed tools, risks, and scopes."""
    from .registry import TOOLS, load_tools

    load_tools()
    from .plugins import load_plugins

    load_plugins(home() / "plugins", load().plugins)
    table = Table("Tool", "Risk", "Scope")
    for entry in TOOLS.values():
        table.add_row(entry.name, entry.risk.name, entry.scope)
    console.print(table)


@app.command()
def doctor(json_output: bool = typer.Option(False, "--json")):
    """Check local setup without contacting services or printing credentials."""
    from .doctor import diagnose

    checks = diagnose()
    if json_output:
        typer.echo(json.dumps(checks, ensure_ascii=False))
    else:
        table = Table("Check", "Status", "Detail")
        for item in checks:
            table.add_row(item["check"], item["status"].upper(), item["detail"])
        console.print(table)
    if any(item["status"] == "error" for item in checks):
        raise typer.Exit(1)


@app.command()
def audit(output: Path | None = None):
    """Show recent audit entries or export up to 500 entries locally."""
    data = state().logs(limit=500)
    if output:
        output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        console.print(data)


if __name__ == "__main__":
    app()
