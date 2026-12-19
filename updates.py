"""Daily release checks and explicit, verified update downloads."""

import hashlib
import json
import math
import pkgutil
import re
import sys
import threading
import time
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

REPOSITORY = "Thorian/cixnet-reticulum-client"
RELEASES = f"https://github.com/{REPOSITORY}/releases"
LATEST = f"https://api.github.com/repos/{REPOSITORY}/releases/latest"
DAY = 24 * 60 * 60
MAX_DOWNLOAD = 256 * 1024 * 1024


def version_number(value):
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", value or "")
    if not match:
        raise ValueError("Invalid release version")
    return tuple(int(part) for part in match.groups())


def installed_version():
    # Android keeps Python resources in its import archive, not beside __file__.
    data = pkgutil.get_data(__name__, "package.json")
    if data is None:
        raise RuntimeError("The app version metadata is missing")
    return json.loads(data)["version"]


class GitHubRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlparse(newurl)
        if target.scheme != "https" or target.hostname not in {
            "github.com",
            "api.github.com",
            "release-assets.githubusercontent.com",
            "objects.githubusercontent.com",
        }:
            raise ValueError("Unexpected update download destination")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Updates:
    def __init__(self, profiles, install_android=None):
        self.profiles = profiles
        self.directory = profiles.directory / "updates"
        self.directory.mkdir(exist_ok=True)
        self.path = self.directory / "state.json"
        self.lock = threading.RLock()
        self.stop = threading.Event()
        self.schedule_changed = threading.Event()
        self.current = installed_version()
        self.android_installer = install_android
        self.platform = (
            "android"
            if install_android
            else ("windows" if sys.platform == "win32" else "source")
        )
        self.state = {"checked": 0, "latest": None, "dismissed": ""}
        self._load_state()
        self.phase = "idle"
        self.error = ""
        self.downloaded = 0

    @property
    def asset_name(self):
        return (
            "ciXnet-debug.apk" if self.platform == "android" else "ciXnet-windows.zip"
        )

    def _load_state(self):
        try:
            cached = json.loads(self.path.read_text("utf-8"))
            checked = cached["checked"]
            if type(checked) not in (int, float) or not math.isfinite(checked):
                raise ValueError("Invalid update check time")
            latest = cached.get("latest")
            if latest:
                version_number(latest["version"])
                tag = "v" + latest["version"]
                asset = latest.get("asset")
                if latest["url"] != RELEASES + "/tag/" + tag:
                    raise ValueError("Invalid cached release URL")
                if asset is not None:
                    name = asset["name"]
                    if (
                        name != self.asset_name
                        or asset["url"] != f"{RELEASES}/download/{tag}/{name}"
                        or not re.fullmatch(r"[0-9a-f]{64}", asset["sha256"])
                        or type(asset["size"]) is not int
                        or not 0 < asset["size"] <= MAX_DOWNLOAD
                    ):
                        raise ValueError("Invalid cached release asset")
            self.state.update(
                checked=max(0, min(time.time(), checked)),
                latest=latest,
                dismissed=str(cached.get("dismissed", ""))[:64],
            )
        except (OSError, ValueError, KeyError, TypeError, OverflowError):
            pass

    def _save(self):
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(self.state), "utf-8")
        temporary.replace(self.path)

    def enabled(self):
        return self.profiles.read()["settings"].get("checkUpdates", True)

    def status(self):
        with self.lock:
            failure = self.directory / "install-error.txt"
            if self.phase == "installing" and failure.exists():
                self.error = failure.read_text("utf-8", errors="replace")[:200]
                self.phase = "ready"
            latest = self.state.get("latest")
            available = bool(
                latest
                and version_number(latest["version"]) > version_number(self.current)
            )
            return dict(
                current=self.current,
                enabled=self.enabled(),
                checked=self.state["checked"],
                available=available,
                release=latest if available else None,
                dismissed=self.state["dismissed"],
                phase=self.phase,
                error=self.error,
                downloaded=self.downloaded,
                platform=self.platform,
                canInstall=bool(
                    self.android_installer
                    or (sys.platform == "win32" and getattr(sys, "frozen", False))
                ),
            )

    def start(self):
        def watch():
            while not self.stop.is_set():
                if self.enabled():
                    self.check()
                with self.lock:
                    delay = max(1, self.state["checked"] + DAY - time.time())
                self.schedule_changed.wait(delay if self.enabled() else DAY)
                self.schedule_changed.clear()

        threading.Thread(target=watch, daemon=True, name="release-check").start()

    def close(self):
        self.stop.set()
        self.schedule_changed.set()

    def check(self, manual=False):
        with self.lock:
            elapsed = time.time() - self.state["checked"]
            if self.phase in ("checking", "downloading", "installing") or elapsed < (
                60 if manual else DAY
            ):
                return self.status()
            # Persist attempts, including failures: offline clients never retry in a loop.
            self.state["checked"] = time.time()
            previous_phase = self.phase
            previous_release = self.state["latest"]
            self.phase, self.error = "checking", ""
        try:
            with self.lock:
                self._save()
            request = Request(
                LATEST,
                headers={
                    "Accept": "application/vnd.github+json",
                    "User-Agent": "ciXnet/" + self.current,
                },
            )
            with build_opener(GitHubRedirects()).open(request, timeout=20) as response:
                raw = response.read(1024 * 1024 + 1)
            if len(raw) > 1024 * 1024:
                raise ValueError("Release response is too large")
            latest = self.parse_release(json.loads(raw))
            with self.lock:
                self.state["latest"] = latest
                self._save()
        except Exception as error:
            with self.lock:
                self.error = str(error)[:200]
        finally:
            with self.lock:
                self.phase = (
                    "ready"
                    if previous_phase == "ready"
                    and previous_release == self.state["latest"]
                    else "idle"
                )
        return self.status()

    def parse_release(self, release):
        tag = release["tag_name"]
        version_number(tag)
        if release.get("draft") or release.get("prerelease"):
            raise ValueError("This release is not a stable version")
        asset_name = self.asset_name
        asset = next(
            (
                item
                for item in release.get("assets", [])
                if item.get("name") == asset_name
            ),
            None,
        )
        result = dict(version=tag.lstrip("v"), url=RELEASES + "/tag/" + tag, asset=None)
        if asset:
            url = f"{RELEASES}/download/{tag}/{asset_name}"
            if asset.get("browser_download_url") != url or not re.fullmatch(
                r"sha256:[0-9a-f]{64}", asset.get("digest") or ""
            ):
                raise ValueError("Release asset has no valid URL or SHA-256 digest")
            size = asset.get("size")
            if type(size) is not int or not 0 < size <= MAX_DOWNLOAD:
                raise ValueError("Invalid update size")
            result["asset"] = dict(
                url=url, size=size, sha256=asset["digest"][7:], name=asset_name
            )
        return result

    def dismiss(self):
        with self.lock:
            if self.state["latest"]:
                self.state["dismissed"] = self.state["latest"]["version"]
                self._save()
        return self.status()

    def download(self):
        with self.lock:
            if self.phase in ("checking", "downloading", "installing"):
                return self.status()
            status = self.status()
            if not status["available"] or not status["release"]["asset"]:
                raise ValueError("No update download is available")
            asset = dict(status["release"]["asset"])
            self.phase, self.error, self.downloaded = "downloading", "", 0
        threading.Thread(
            target=self._download, args=(asset,), daemon=True, name="update-download"
        ).start()
        return self.status()

    def _download(self, asset):
        temporary = self.directory / "download.tmp"
        try:
            digest = hashlib.sha256()
            request = Request(
                asset["url"], headers={"User-Agent": "ciXnet/" + self.current}
            )
            with (
                build_opener(GitHubRedirects()).open(request, timeout=30) as response,
                temporary.open("wb") as output,
            ):
                while chunk := response.read(256 * 1024):
                    if self.stop.is_set():
                        raise ValueError("Download cancelled")
                    if self.downloaded + len(chunk) > asset["size"]:
                        raise ValueError("Update exceeds its published size")
                    output.write(chunk)
                    digest.update(chunk)
                    with self.lock:
                        self.downloaded += len(chunk)
            if (
                self.downloaded != asset["size"]
                or digest.hexdigest() != asset["sha256"]
            ):
                raise ValueError("Update checksum does not match the GitHub release")
            temporary.replace(self.directory / asset["name"])
            with self.lock:
                self.phase = "ready"
        except Exception as error:
            with self.lock:
                self.phase, self.error = "idle", str(error)[:200]
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                # A locked temporary file must not hide the download failure.
                pass

    def install(self):
        with self.lock:
            if self.phase != "ready" and not (
                self.phase == "installing" and self.android_installer
            ):
                raise ValueError("Download and verify the update first")
            asset = self.state["latest"]["asset"]
            package = self.directory / asset["name"]
            try:
                with package.open("rb") as downloaded:
                    digest = hashlib.file_digest(downloaded, "sha256").hexdigest()
                if digest != asset["sha256"]:
                    raise ValueError("The downloaded update has changed")
            except (OSError, ValueError):
                self.phase = "idle"
                self.downloaded = 0
                raise
            if self.android_installer:
                self.android_installer(str(package))
            elif sys.platform == "win32" and getattr(sys, "frozen", False):
                from desktop_update import prepare_install

                prepare_install(package, self.profiles.directory)
            else:
                raise ValueError("Install source builds manually from the release page")
            self.phase = "installing"
        return self.status()
