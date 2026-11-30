"""Stage portable Windows updates before asking the desktop window to close."""

import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path, PurePosixPath


def extract_bundle(package, stage):
    """Release archives contain one ciXnet directory and no links or parent paths."""
    with zipfile.ZipFile(package) as archive:
        entries = archive.infolist()
        total = sum(item.file_size for item in entries)
        if len(entries) > 10000 or total > 1024 * 1024 * 1024:
            raise ValueError("Update archive is too large")
        if shutil.disk_usage(stage).free < total + 20 * 1024 * 1024:
            raise ValueError("Not enough disk space to stage the update")
        seen = set()
        for item in entries:
            path = PurePosixPath(item.filename)
            if (
                path.is_absolute()
                or not path.parts
                or path.parts[0] != "ciXnet"
                or any(
                    part in ("..", ".") or ":" in part or "\\" in part
                    for part in path.parts
                )
                or stat.S_ISLNK(item.external_attr >> 16)
            ):
                raise ValueError("Unsafe update archive path")
            key = item.filename.casefold()
            if key in seen:
                raise ValueError("Duplicate update archive path")
            seen.add(key)
        archive.extractall(stage)
    if (
        not (stage / "ciXnet" / "ciXnet.exe").is_file()
        or not (stage / "ciXnet" / "ciXnet-service.exe").is_file()
    ):
        raise ValueError("Update archive is missing the client executables")


def prepare_install(package, data):
    target = Path(sys.executable).resolve().parent
    data = data.resolve()
    if data.is_relative_to(target):
        raise ValueError(
            "Move the client data folder outside the application folder before updating"
        )
    parent_pid = int(os.environ["CIXNET_DESKTOP_PID"])
    stage = Path(tempfile.mkdtemp(prefix=".cixnet-update-", dir=target.parent))
    try:
        extract_bundle(package, stage)
        config = dict(
            target=str(target),
            stage=str(stage),
            data=str(data),
            pids=[parent_pid, os.getpid()],
            arguments=subprocess.list2cmdline(["--data", str(data)]),
        )
        (package.parent / "install-error.txt").unlink(missing_ok=True)
        config_path = package.parent / "install.json"
        config_path.write_text(json.dumps(config), "utf-8")
        script = package.parent / "install.ps1"
        script.write_text(INSTALL_SCRIPT, "utf-8")
        subprocess.Popen(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(script),
                "-Configuration",
                str(config_path),
            ],
            cwd=str(package.parent),
            creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        request = package.parent / "install-request.json"
        temporary = request.with_suffix(".tmp")
        temporary.write_text(json.dumps(dict(pid=parent_pid)), "utf-8")
        temporary.replace(request)
    except Exception:
        # Only this freshly created staging directory can be removed here.
        if stage.parent == target.parent and stage.name.startswith(".cixnet-update-"):
            shutil.rmtree(stage)
        raise


INSTALL_SCRIPT = r"""param([Parameter(Mandatory=$true)][string]$Configuration)
$ErrorActionPreference = 'Stop'
$config = Get-Content -LiteralPath $Configuration -Raw | ConvertFrom-Json
$target = [IO.Path]::GetFullPath($config.target)
$stage = [IO.Path]::GetFullPath($config.stage)
$backup = $target + '.previous'
$log = Join-Path (Split-Path -Parent $Configuration) 'install-error.txt'
try {
    foreach ($processId in $config.pids) {
        $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($process -and !$process.WaitForExit(180000)) { throw 'ciXnet did not close; update cancelled' }
    }
    if ((Split-Path -Parent $stage) -ne (Split-Path -Parent $target) -or
        !(Split-Path -Leaf $stage).StartsWith('.cixnet-update-')) { throw 'Invalid staging path' }
    # The previous bundle is the only recursive removal target, beside the current bundle.
    if ([IO.Path]::GetFullPath($backup) -ne ($target + '.previous')) { throw 'Invalid backup path' }
    if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
    Move-Item -LiteralPath $target -Destination $backup
    try { Move-Item -LiteralPath (Join-Path $stage 'ciXnet') -Destination $target }
    catch { Move-Item -LiteralPath $backup -Destination $target; throw }
    Remove-Item -LiteralPath $stage
    Remove-Item -LiteralPath (Join-Path (Split-Path -Parent $Configuration) 'install-request.json') -ErrorAction SilentlyContinue
    Start-Process -FilePath (Join-Path $target 'ciXnet.exe') -ArgumentList $config.arguments -WindowStyle Normal
} catch {
    $_.Exception.Message | Set-Content -LiteralPath $log
}
"""
