"""Use a synthetic bundle emitted by MeshChatX's upstream export builder."""

import json
import tempfile
import unittest
from pathlib import Path

import test_core  # noqa: F401

from history_archive import export_history, import_history
from messaging import Messaging

FIXTURES = Path(__file__).parent / "fixtures"


class MeshChatXMigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = Messaging(Path(self.temp.name))
        self.bundle = json.loads(
            (FIXTURES / "meshchatx-messages-v2.json").read_text(encoding="utf-8")
        )
        self.owner = json.loads(
            (FIXTURES / "meshchatx-messages-v2-provenance.json").read_text()
        )["owner"]

    def tearDown(self):
        self.store.db.close()
        self.temp.cleanup()

    def test_invalid_contact_address_is_a_validation_error(self):
        self.bundle["contacts"] = [{"name": "Invalid", "lxmf_address": ["bad"]}]
        with self.assertRaisesRegex(ValueError, "contact address"):
            import_history(self.store, self.owner, json.dumps(self.bundle))
        self.assertEqual(self.store.history(self.owner), [])

    def test_upstream_bundle_imports_files_names_and_preserves_unknown_fields(self):
        self.assertEqual(
            import_history(self.store, self.owner, json.dumps(self.bundle))["imported"],
            2,
        )
        rows = self.store.db.execute(
            "SELECT direction,content,timestamp,status FROM messages ORDER BY timestamp"
        ).fetchall()
        self.assertEqual(
            rows,
            [
                ("in", "Hello 🌲", 1234.5, "imported"),
                ("out", "Reply", 1235, "imported"),
            ],
        )
        self.assertEqual(
            self.store.db.execute(
                "SELECT data FROM attachments ORDER BY position"
            ).fetchall(),
            [(b"hello",), (b"\x89PNG\r\n\x1a\n",), (b"abc",)],
        )
        self.assertEqual(self.store.peer_names["ab" * 16], "Test friend")
        exported = json.loads(export_history(self.store, self.owner))
        self.assertEqual(
            exported["messages"][0]["metadata"]["record"], self.bundle["messages"][0]
        )
        self.assertEqual(
            self.store.db.execute("SELECT count(*) FROM outbox").fetchone()[0], 0
        )
        self.assertEqual(
            import_history(self.store, self.owner, json.dumps(self.bundle))["skipped"],
            2,
        )
        other_dir = Path(self.temp.name) / "restored"
        other_dir.mkdir()
        other = Messaging(other_dir)
        try:
            import_history(other, self.owner, json.dumps(exported))
            self.assertEqual(
                json.loads(export_history(other, self.owner))["messages"][0][
                    "metadata"
                ],
                exported["messages"][0]["metadata"],
            )
        finally:
            other.db.close()

    def test_wrong_identity_and_mixed_identity_bundle_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "selected identity"):
            import_history(self.store, "cd" * 16, json.dumps(self.bundle))
        self.bundle["messages"][1]["source_hash"] = "cd" * 16
        with self.assertRaises(ValueError):
            import_history(self.store, self.owner, json.dumps(self.bundle))
        self.assertEqual(
            self.store.db.execute("SELECT count(*) FROM messages").fetchone()[0], 0
        )

    def test_corrupt_attachment_rejects_entire_bundle(self):
        fields = json.loads(self.bundle["messages"][0]["fields"])
        fields["file_attachments"][0]["file_bytes"] = "%%%"
        self.bundle["messages"][0]["fields"] = fields
        with self.assertRaises(ValueError):
            import_history(self.store, self.owner, json.dumps(self.bundle))
        self.assertEqual(
            self.store.db.execute("SELECT count(*) FROM messages").fetchone()[0], 0
        )

    def test_direction_comes_from_addresses_not_untrusted_incoming_flag(self):
        self.bundle["messages"][0]["is_incoming"] = 0
        import_history(self.store, self.owner, json.dumps(self.bundle))
        self.assertEqual(
            self.store.db.execute(
                "SELECT direction FROM messages WHERE id=?", ("12" * 32,)
            ).fetchone()[0],
            "in",
        )
