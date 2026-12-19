"""Complete profile restores validate first and roll back failed merges."""

import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import test_core  # noqa: F401

from messaging import Messaging
from nomad_browser import NomadBrowser
from profile_backup import export_profile, restore_profile
from profiles import ProfileStore
from web_services import WebServices


class ProfileBackupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.apps = []
        self.source = self.app("source")
        self.target = self.app("target")
        self.profile = self.source.profiles.create("Backup identity")
        self.owner = self.profile["id"]
        self.source.profiles.update(
            self.owner,
            {
                **self.profile,
                "display_name": "Public name",
                "color": "teal",
                "icon": "pine-tree",
            },
        )
        self.source.messaging.store(
            "12" * 32,
            self.owner,
            "ab" * 16,
            "in",
            "Saved text",
            "received",
            [{"name": "note.txt", "data": b"bytes\x00", "image": False}],
        )
        self.source.browser.bookmark(self.owner, "ab" * 16 + ":/page/index.mu", "Home")
        self.source.browser.page_identity(
            self.owner, "ab" * 16 + ":/page/index.mu", True
        )
        self.source.web.save(self.owner, "test", "cd" * 16)

    def app(self, name):
        profiles = ProfileStore(Path(self.temp.name) / name)
        with patch("web_services.Discovery.start"):
            web = WebServices(profiles)
        app = SimpleNamespace(
            profiles=profiles,
            messaging=Messaging(profiles.directory),
            web=web,
            browser=NomadBrowser(profiles, web),
            protection=Mock(),
        )
        self.apps.append(app)
        return app

    def tearDown(self):
        for app in self.apps:
            app.messaging.db.close()
            app.browser.db.close()
            app.web.db.close()

        self.temp.cleanup()

    def test_unicode_history_keeps_its_utf8_size_during_restore(self):
        text = "\U0001f642" * 1000
        self.source.messaging.store(
            "34" * 32, self.owner, "ab" * 16, "in", text, "received"
        )
        data = export_profile(self.source, self.owner)
        with patch("history_archive.MAX_BYTES", len(data)):
            restore_profile(self.target, data.decode())
        self.assertEqual(self.target.messaging.history(self.owner)[-1]["content"], text)

    def test_drafts_restore_without_overwriting_a_newer_local_draft(self):
        key = json.dumps([self.owner, "ab" * 16])
        self.source.messaging.drafts.save(self.owner, key, "Unsent text")
        data = export_profile(self.source, self.owner).decode()
        restore_profile(self.target, data)
        self.assertEqual(
            self.target.messaging.drafts.get(self.owner, key), "Unsent text"
        )
        self.target.messaging.drafts.save(self.owner, key, "Newer local text")
        restore_profile(self.target, data)
        self.assertEqual(
            self.target.messaging.drafts.get(self.owner, key), "Newer local text"
        )

    def test_new_device_restore_preserves_key_history_profile_and_settings(self):
        data = export_profile(self.source, self.owner).decode()
        result = restore_profile(self.target, data, True)
        self.assertEqual(result["imported"], 1)
        self.assertTrue(result["restart_required"])
        self.assertEqual(
            self.target.profiles.export(self.owner),
            self.source.profiles.export(self.owner),
        )
        self.assertEqual(self.target.profiles.get(self.owner)["icon"], "pine-tree")
        self.assertEqual(self.target.browser.bookmarks(self.owner)[0]["name"], "Home")
        self.assertTrue(
            self.target.browser.page_identity(
                self.owner, "ab" * 16 + ":/page/another.mu"
            )["identify"]
        )
        self.assertIn(
            {"suffix": "test", "address": "cd" * 16},
            self.target.web.servers(self.owner)["saved"],
        )
        self.assertEqual(
            self.target.messaging.db.execute("SELECT data FROM attachments").fetchone()[
                0
            ],
            b"bytes\x00",
        )
        self.assertEqual(
            self.target.messaging.db.execute("SELECT count(*) FROM outbox").fetchone()[
                0
            ],
            0,
        )
        self.assertEqual(restore_profile(self.target, data)["skipped"], 1)

    def test_restore_keeps_shared_settings_unless_selected(self):
        data = export_profile(self.source, self.owner).decode()
        before = self.target.profiles.read()["settings"]
        restore_profile(self.target, data)
        self.assertEqual(self.target.profiles.read()["settings"], before)
        self.assertNotIn(
            {"suffix": "test", "address": "cd" * 16},
            self.target.web.servers(self.owner)["saved"],
        )

    def test_invalid_key_or_late_write_failure_leaves_no_partial_profile(self):
        data = export_profile(self.source, self.owner).decode()
        bad = json.loads(data)
        bad["private_key"] = "AAAA"
        with self.assertRaises(ValueError):
            restore_profile(self.target, json.dumps(bad))
        with patch.object(
            self.target.profiles, "save_settings", side_effect=OSError("Disk full")
        ):
            with self.assertRaises(OSError):
                restore_profile(self.target, data, True)
        self.assertEqual(self.target.profiles.read()["profiles"], [])
        self.assertEqual(
            self.target.messaging.db.execute(
                "SELECT count(*) FROM messages"
            ).fetchone()[0],
            0,
        )
        self.assertEqual(
            self.target.browser.db.execute("SELECT count(*) FROM bookmarks").fetchone()[
                0
            ],
            0,
        )
        self.assertFalse(
            (self.target.profiles.directory / (self.owner + ".identity")).exists()
        )
