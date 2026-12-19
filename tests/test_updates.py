"""Release scheduling, download integrity, and installer boundaries."""

import hashlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from desktop_update import INSTALL_SCRIPT, extract_bundle
from updates import DAY, RELEASES, Updates, version_number


def release(version="0.1.9", content=b"package", android=False):
    name = "ciXnet-debug.apk" if android else "ciXnet-windows.zip"
    return dict(
        tag_name="v" + version,
        draft=False,
        prerelease=False,
        assets=[
            dict(
                name=name,
                size=len(content),
                digest="sha256:" + hashlib.sha256(content).hexdigest(),
                browser_download_url=f"{RELEASES}/download/v{version}/{name}",
            )
        ],
    )


class PackagedVersionTests(unittest.TestCase):
    def test_version_is_read_from_import_archive_without_extracted_metadata(self):
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "app.zip"
            with zipfile.ZipFile(archive, "w") as bundle:
                bundle.write(
                    Path(__file__).resolve().parents[1] / "updates.py", "updates.py"
                )
                bundle.writestr("package.json", json.dumps({"version": "0.1.9"}))
            result = subprocess.run(
                [
                    sys.executable,
                    "-I",
                    "-c",
                    "import sys; sys.path.insert(0, sys.argv[1]); import updates; print(updates.installed_version())",
                    str(archive),
                ],
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertEqual(result.stdout.strip(), "0.1.9")


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.settings = {"checkUpdates": True}
        self.profiles = SimpleNamespace(
            directory=Path(self.temp.name), read=lambda: dict(settings=self.settings)
        )
        self.version_patch = patch("updates.installed_version", return_value="0.1.8")
        self.version_patch.start()
        self.updates = Updates(self.profiles)

    def tearDown(self):
        self.version_patch.stop()
        self.updates.close()
        self.temp.cleanup()

    def response(self, data):
        opener = Mock()
        opener.open.return_value = io.BytesIO(data)
        return patch("updates.build_opener", return_value=opener), opener

    def test_changed_package_can_be_downloaded_again(self):
        updates = self.updates
        updates.state["latest"] = updates.parse_release(release())
        updates.phase = "ready"
        (updates.directory / "ciXnet-windows.zip").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "changed"):
            updates.install()
        self.assertEqual(updates.status()["phase"], "idle")

    def test_platform_switch_ignores_incompatible_cached_asset(self):
        self.updates.state["latest"] = self.updates.parse_release(release())
        self.updates._save()
        android = Updates(self.profiles, install_android=Mock())
        self.assertFalse(android.status()["available"])

    def test_daily_check_is_persisted_across_restart(self):
        context, opener = self.response(json.dumps(release()).encode())
        with context:
            self.assertTrue(self.updates.check()["available"])
            self.updates.check()
            restarted = Updates(self.profiles)
            restarted.check()
        self.assertEqual(opener.open.call_count, 1)
        self.assertEqual(restarted.status()["release"]["version"], "0.1.9")

    def test_failed_checks_do_not_retry_until_next_day(self):
        context, opener = self.response(b"not JSON")
        with context:
            self.updates.check()
            self.assertTrue(self.updates.status()["error"])
            self.updates.check()
            self.assertEqual(opener.open.call_count, 1)
            self.updates.state["checked"] -= DAY
            self.updates.check()
            self.assertEqual(opener.open.call_count, 2)

    def test_failed_state_write_does_not_leave_check_running(self):
        with patch.object(self.updates, "_save", side_effect=OSError("Disk full")):
            result = self.updates.check(manual=True)
        self.assertEqual(result["phase"], "idle")
        self.assertIn("Disk full", result["error"])
        self.updates.state["checked"] -= DAY
        context, _ = self.response(json.dumps(release()).encode())
        with context:
            self.assertTrue(self.updates.check()["available"])

    def test_disabling_checks_prevents_background_request(self):
        self.settings["checkUpdates"] = False
        self.updates.schedule_changed = Mock()
        self.updates.stop = Mock()
        self.updates.stop.is_set.side_effect = [False, True]
        with (
            patch.object(self.updates, "check") as check,
            patch("updates.threading.Thread") as thread,
        ):
            self.updates.start()
            thread.call_args.kwargs["target"]()
        check.assert_not_called()
        self.updates.schedule_changed.wait.assert_called_once_with(DAY)

    def test_version_comparison_and_rejection_of_prereleases(self):
        self.assertGreater(version_number("v0.1.10"), version_number("0.1.9"))
        for value in ("latest", "0.1.9-preview", "../../evil"):
            with self.assertRaises(ValueError):
                version_number(value)
        with self.assertRaises(ValueError):
            self.updates.parse_release({**release(), "prerelease": True})
        unsafe = release()
        unsafe["assets"][0]["browser_download_url"] = "https://example.org/update.zip"
        with self.assertRaises(ValueError):
            self.updates.parse_release(unsafe)

    def test_verified_download_and_android_install_handoff(self):
        install = Mock()
        self.updates.android_installer = install
        self.updates.platform = "android"
        self.updates.state["latest"] = self.updates.parse_release(release(android=True))
        asset = self.updates.state["latest"]["asset"]
        context, opener = self.response(b"package")
        with context:
            self.updates._download(asset)
        self.assertEqual(self.updates.phase, "ready")
        self.updates.install()
        install.assert_called_once_with(
            str(self.updates.directory / "ciXnet-debug.apk")
        )
        (self.updates.directory / "ciXnet-debug.apk").write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.updates.install()
        self.assertEqual(install.call_count, 1)

    def test_checksum_failure_cannot_reach_installer(self):
        self.updates.state["latest"] = self.updates.parse_release(release())
        context, opener = self.response(b"invalid")
        with context:
            self.updates._download(self.updates.state["latest"]["asset"])
        self.assertIn("checksum", self.updates.error)
        self.assertFalse((self.updates.directory / "ciXnet-windows.zip").exists())
        with self.assertRaises(ValueError):
            self.updates.install()

    def test_failed_download_recovers_when_temporary_file_is_locked(self):
        asset = self.updates.parse_release(release())["asset"]
        self.updates.phase = "downloading"
        context, _ = self.response(b"invalid")
        with (
            context,
            patch("pathlib.Path.unlink", side_effect=PermissionError("Locked")),
        ):
            self.updates._download(asset)
        self.assertEqual(self.updates.phase, "idle")
        self.assertIn("checksum", self.updates.error)
        self.assertFalse((self.updates.directory / asset["name"]).exists())

    @unittest.skipUnless(sys.platform == "win32", "Windows installer")
    def test_folder_swap_preserves_existing_backup_and_rolls_back(self):
        for complete in (False, True):
            with self.subTest(complete=complete), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                target = root / "ciXnet"
                backup = root / "ciXnet.previous"
                stage = root / ".cixnet-update-test"
                for folder in (target, backup, stage):
                    folder.mkdir()
                (backup / "notes").write_text("keep")
                (target / "version").write_text("old")
                if complete:
                    (stage / "ciXnet").mkdir()
                    (stage / "ciXnet" / "version").write_text("new")
                config = root / "install.json"
                config.write_text(
                    json.dumps(dict(target=str(target), stage=str(stage), pids=[]))
                )
                script = root / "test.ps1"
                # Exercise the folder swap without launching a desktop client.
                script.write_text(
                    INSTALL_SCRIPT.replace(
                        "    Start-Process -FilePath",
                        "    return\n    Start-Process -FilePath",
                    )
                )
                subprocess.run(
                    [
                        "powershell.exe",
                        "-NoProfile",
                        "-NonInteractive",
                        "-ExecutionPolicy",
                        "Bypass",
                        "-File",
                        str(script),
                        str(config),
                    ],
                    check=True,
                    timeout=20,
                )
                self.assertEqual((backup / "notes").read_text(), "keep")
                self.assertEqual(
                    (target / "version").read_text(), "new" if complete else "old"
                )
                self.assertEqual((root / "install-error.txt").exists(), not complete)
                if complete:
                    (saved,) = root.glob("ciXnet.previous.*")
                    self.assertEqual((saved / "version").read_text(), "old")

    def test_archive_traversal_and_missing_executables_are_rejected(self):
        package = Path(self.temp.name) / "update.zip"
        stage = Path(self.temp.name) / "stage"
        stage.mkdir()
        for name in (
            "../escape",
            "ciXnet/../../escape",
            "ciXnet/C:/escape",
            "ciXnet/file.txt",
        ):
            with self.subTest(name=name):
                with zipfile.ZipFile(package, "w") as archive:
                    archive.writestr(name, b"bad")
                with self.assertRaises(ValueError):
                    extract_bundle(package, stage)
        self.assertFalse((Path(self.temp.name) / "escape").exists())


if __name__ == "__main__":
    unittest.main()
