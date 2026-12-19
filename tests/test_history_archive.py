"""History migration must preserve data without replaying network traffic."""

import json
import tempfile
import unittest
from pathlib import Path

import RNS
import test_core  # noqa: F401

from history_archive import export_history, import_history
from messaging import Messaging
from profiles import ProfileStore


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.profiles = ProfileStore(self.root)
        self.owner = self.profiles.create("Archive test")["id"]
        self.peer = "ab" * 16
        self.store = Messaging(self.root)

    def tearDown(self):
        self.store.db.close()
        self.temp.cleanup()

    def test_export_preserves_order_when_timestamps_match(self):
        with self.store.db:
            for letter in ("f", "a"):
                self.store.db.execute(
                    "INSERT INTO messages VALUES (?,?,?,?,?,?,?)",
                    (letter * 64, self.owner, self.peer, "in", letter, 42, "received"),
                )
        archive = json.loads(export_history(self.store, self.owner))
        self.assertEqual([row["content"] for row in archive["messages"]], ["f", "a"])

    def test_round_trip_preserves_files_time_and_deduplicates_without_outbox(self):
        ident = "12" * 32
        self.store.store(
            ident,
            self.owner,
            self.peer,
            "out",
            "Hello 🌲",
            "queued",
            [{"name": "photo.png", "data": b"binary\x00payload", "image": True}],
        )
        self.store.db.execute("UPDATE messages SET timestamp=123 WHERE id=?", (ident,))
        self.store.set_blocked(self.owner, self.peer, True)
        self.store.db.execute(
            "INSERT INTO peer_names VALUES (?,?)", (self.peer, "Friend")
        )
        self.store.db.commit()
        archive = export_history(self.store, self.owner).decode()
        target_dir = self.root / "target"
        target_dir.mkdir()
        target = Messaging(target_dir)
        try:
            self.assertEqual(
                import_history(target, self.owner, archive),
                {"imported": 1, "skipped": 0},
            )
            self.assertEqual(
                import_history(target, self.owner, archive),
                {"imported": 0, "skipped": 1},
            )
            self.assertEqual(
                target.db.execute(
                    "SELECT content,timestamp,status FROM messages"
                ).fetchone(),
                ("Hello 🌲", 123, "imported"),
            )
            self.assertEqual(
                target.db.execute("SELECT data FROM attachments").fetchone()[0],
                b"binary\x00payload",
            )
            self.assertEqual(
                target.db.execute("SELECT count(*) FROM outbox").fetchone()[0], 0
            )
            self.assertEqual(target.blocked_contacts(self.owner), [self.peer])
            self.assertEqual(target.peer_names[self.peer], "Friend")
        finally:
            target.db.close()

    def test_invalid_later_record_does_not_partially_import(self):
        self.store.store(
            "12" * 32, self.owner, self.peer, "in", "Original", "delivered"
        )
        archive = json.loads(export_history(self.store, self.owner))
        archive["messages"][0]["id"] = "34" * 32
        archive["messages"].append({"id": "bad"})
        with self.assertRaises(ValueError):
            import_history(self.store, self.owner, json.dumps(archive))
        self.assertEqual(
            self.store.db.execute("SELECT count(*) FROM messages").fetchone()[0], 1
        )
        archive["owner"] = "cd" * 16
        with self.assertRaisesRegex(ValueError, "identity first"):
            import_history(self.store, self.owner, json.dumps(archive))

    def test_raw_identity_uses_reticulum_file_format_and_keeps_lxmf_address(self):
        data = self.profiles.export(self.owner)
        path = self.root / "external.identity"
        path.write_bytes(data)
        identity = RNS.Identity.from_file(str(path))
        self.assertEqual(identity.hash.hex(), self.owner)
        other = ProfileStore(self.root / "imported")
        profile = other.create("Restored", identity.get_private_key())
        self.assertEqual(profile["id"], self.owner)
        self.assertEqual(
            RNS.Destination.hash_from_name_and_identity("lxmf.delivery", identity),
            RNS.Destination.hash_from_name_and_identity(
                "lxmf.delivery",
                RNS.Identity.from_file(
                    str(other.directory / (self.owner + ".identity"))
                ),
            ),
        )

    def test_export_is_owner_scoped_and_existing_rows_are_not_overwritten(self):
        self.store.store("12" * 32, self.owner, self.peer, "in", "Keep me", "delivered")
        self.store.store(
            "34" * 32, "cd" * 16, self.peer, "in", "Other identity", "delivered"
        )
        archive = json.loads(export_history(self.store, self.owner))
        self.assertEqual(len(archive["messages"]), 1)
        archive["messages"][0]["content"] = "Changed"
        self.assertEqual(
            import_history(self.store, self.owner, json.dumps(archive))["skipped"], 1
        )
        self.assertEqual(
            self.store.db.execute(
                "SELECT content FROM messages WHERE owner=?", (self.owner,)
            ).fetchone()[0],
            "Keep me",
        )

    def test_archive_api_requires_existing_unlocked_identity(self):
        from unittest.mock import Mock

        from http_api import Application, IdentityDownload

        app = Application.__new__(Application)
        app.profiles, app.messaging = self.profiles, self.store
        app.protection = Mock()
        result = app.post("/api/history/export", {"owner": self.owner})
        self.assertIsInstance(result, IdentityDownload)
        app.protection.require_unlocked.assert_called_with(self.owner)
        app.protection.require_unlocked.side_effect = ValueError("Identity locked")
        with self.assertRaisesRegex(ValueError, "locked"):
            app.post(
                "/api/history/import",
                {"owner": self.owner, "archive": result.data.decode()},
            )
        with self.assertRaises(ValueError):
            app.post("/api/history/export", {})

    def test_pin_limit_rejects_import_without_partial_changes(self):
        peers = [f"{number:032x}" for number in range(100)]
        self.store.db.executemany(
            "INSERT INTO pinned_contacts VALUES (?,?)",
            [(self.owner, peer) for peer in peers],
        )
        self.store.db.commit()
        archive = json.loads(export_history(self.store, self.owner))
        archive["pinned"] = ["ff" * 16]
        with self.assertRaisesRegex(ValueError, "100 conversations"):
            import_history(self.store, self.owner, json.dumps(archive))
        self.assertEqual(set(self.store.conversations.pins(self.owner)), set(peers))
