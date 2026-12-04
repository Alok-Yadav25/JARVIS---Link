$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
if (!(Test-Path ".venv\Scripts\python.exe")) {
    Write-Host "Install first: py -3.11 -m venv .venv"
    Write-Host ".venv\Scripts\python -m pip install -e '.[dev,desktop,web]'"
    Write-Host "npm ci"
    exit 1
}
& .venv\Scripts\python.exe scripts/dev.py
