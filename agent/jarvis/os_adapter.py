"""Fixed OS operations only. No shell=True, arbitrary script, or LLM-supplied program arguments."""

import asyncio
import os
import platform
from pathlib import Path


class Desktop:
    def __init__(self):
        self.platform = platform.system()

    async def fixed(self, args):
        proc = await asyncio.create_subprocess_exec(
            *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            out, err = await asyncio.wait_for(proc.communicate(), 10)
        except BaseException:
            proc.kill()
            await proc.wait()
            raise
        if proc.returncode:
            raise RuntimeError(err.decode(errors="replace")[:200] or "OS operation failed")
        return out.decode(errors="replace")[:8000]

    async def open_path(self, path: Path):
        if self.platform == "Windows":
            await asyncio.to_thread(os.startfile, str(path))
        else:
            await self.fixed(["open" if self.platform == "Darwin" else "xdg-open", str(path)])

    async def volume(self, level: int):
        if not 0 <= level <= 100:
            raise ValueError("Volume must be 0–100")
        if self.platform == "Darwin":
            await self.fixed(["osascript", "-e", f"set volume output volume {level}"])
        elif self.platform == "Windows":

            def change():
                from pycaw.pycaw import AudioUtilities

                AudioUtilities.GetSpeakers().EndpointVolume.SetMasterVolumeLevelScalar(level / 100, None)

            await asyncio.to_thread(change)
        else:
            await self.fixed(["pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{level}%"])

    async def media(self, action):
        import pyautogui

        keys = {
            "play_pause": "playpause",
            "next": "nexttrack",
            "previous": "prevtrack",
            "mute": "volumemute",
            "volume_up": "volumeup",
            "volume_down": "volumedown",
        }
        await asyncio.to_thread(pyautogui.press, keys[action])

    async def lock(self):
        if self.platform == "Windows":
            import ctypes

            await asyncio.to_thread(ctypes.windll.user32.LockWorkStation)
        elif self.platform == "Darwin":
            await self.fixed(
                ["/System/Library/CoreServices/Menu Extras/User.menu/Contents/Resources/CGSession", "-suspend"]
            )
        else:
            await self.fixed(["loginctl", "lock-session"])

    async def power(self, action):
        if self.platform == "Windows":
            await self.fixed(["shutdown", "/r" if action == "restart" else "/s", "/t", "30"])
        elif self.platform == "Linux":
            await self.fixed(["systemctl", "reboot" if action == "restart" else "poweroff"])
        else:
            raise RuntimeError("Remote power actions are supported on Windows and Linux only")
