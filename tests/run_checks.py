"""Run affected checks by default; reserve the complete suite for --full rebuilds."""

import argparse
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RADIO = {
    "test_rnode_config",
    "test_bluetooth",
    "test_auto_lora",
    "test_interfaces",
    "test_receiver_startup",
}
AREAS = {
    "auto_lora.py": RADIO,
    "rnode_config.py": RADIO,
    "android_rnode_build.py": RADIO,
    "build_android.py": RADIO | {"test_build_support"},
    "interface_config.py": RADIO,
    "network.py": RADIO
    | {"test_core", "test_dns_announces", "test_stations", "test_discovery_updates"},
    "http_api.py": RADIO | {"test_private_api", "test_protection", "test_codec2"},
    "updates.py": {"test_updates"},
    "desktop_update.py": {"test_updates", "test_desktop"},
    "desktop.py": {"test_desktop", "test_updates"},
    "external_bridge.py": {"test_external_browser", "test_web_services"},
    "micron_gateway.py": {"test_external_browser"},
    "group_catalog.py": {"test_groups"},
    "group_history.py": {"test_groups"},
    "groups.py": {"test_groups"},
    "rrc_features.py": {"test_groups"},
    "rrc_protocol.py": {"test_groups"},
    "chat_preferences.py": {"test_chat_preferences", "test_notifications"},
    "messaging.py": {"test_integration", "test_incoming", "test_outbox", "test_search"},
    "outbox.py": {"test_outbox", "test_integration"},
    "profiles.py": {"test_core", "test_profile_backup", "test_history_archive"},
    "server.py": {"test_integration", "test_private_api", "test_core"},
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--base", default=os.environ.get("CHECK_BASE") or "HEAD~1")
    args = parser.parse_args()
    os.chdir(ROOT)
    full = args.full or os.environ.get("CHECK_FULL") == "true"
    files = []
    if not full:
        files = subprocess.check_output(
            ["git", "diff", "--name-only", args.base, "HEAD"], text=True
        ).splitlines()
        full = any(
            p.startswith("requirements")
            or p
            in {
                "desktop.spec",
                "build_support.py",
                "pyproject.toml",
                "tests/run_checks.py",
                "package.json",
                "package-lock.json",
            }
            for p in files
        )
    python = set()
    javascript = set()
    for path in files:
        python.update(AREAS.get(path, ()))
        if path.startswith("android/"):
            python.update(RADIO)
        if path.startswith("tests/test_") and path.endswith(".py"):
            python.add(Path(path).stem)
        if path in {"ui/chat-scroll.js", "ui/chat-settings.js", "ui/messaging-ui.js"}:
            javascript.update(
                {
                    "tests/chat-settings.test.js",
                    "tests/message-refresh.test.js",
                    "tests/composer.test.js",
                }
            )
        if path.startswith("ui/micron"):
            javascript.add("tests/micron-compatibility.test.js")
        if path == "ui/app.js":
            javascript.add("tests/poll-visibility.test.js")
        if path == "ui/network-ui.js":
            javascript.add("tests/network-poll.test.js")
        if path.startswith("ui/codec2-") or path.startswith("ui/vendor/codec2/"):
            javascript.update({"tests/codec2.test.js", "tests/voice-playback.test.js"})
        if path.startswith("ui/"):
            javascript.add("tests/frontend.test.js")
            if path.endswith(".js"):
                corresponding = (
                    "tests/" + Path(path).stem.removesuffix("-ui") + ".test.js"
                )
                if Path(corresponding).exists():
                    javascript.add(corresponding)
        if path.startswith("tests/") and path.endswith(".test.js"):
            javascript.add(path)
        if (
            path.endswith(".py")
            and not path.startswith(("tests/", "deployment/", "android/"))
            and path not in AREAS
        ):
            matching = "test_" + Path(path).stem
            if Path("tests", matching + ".py").exists():
                python.add(matching)
    if full:
        python = {p.stem for p in Path("tests").glob("test_*.py")}
        javascript = {str(p) for p in Path("tests").glob("*.test.js")}
    print("Full rebuild checks" if full else "Affected feature checks", flush=True)
    print("Python: " + ", ".join(sorted(python)), flush=True)
    sys.path[:0] = [str(ROOT / "tests"), str(ROOT)]
    if python:
        suite = unittest.defaultTestLoader.loadTestsFromNames(sorted(python))
        if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
            raise SystemExit(1)
    if javascript:
        subprocess.run(["node", "--test", *sorted(javascript)], check=True)


if __name__ == "__main__":
    main()
