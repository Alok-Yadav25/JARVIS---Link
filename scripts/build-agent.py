"""Build a native executable on its target OS. This does not install a startup task."""

import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
subprocess.run(
    [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--name",
        "jarvis",
        "--paths",
        str(root / "agent"),
        "--collect-all",
        "jarvis",
        "--collect-all",
        "groq",
        str(root / "agent/jarvis/__main__.py"),
    ],
    cwd=root,
    check=True,
)
print("Native executable created in dist/. Do not cross-build Windows from macOS.")
