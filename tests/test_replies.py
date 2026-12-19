"""Quoted replies use LXMF fields and remain scoped to their conversation."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import LXMF
import test_core  # noqa: F401

import reply_fields
from messaging import Messaging


class ReplyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = Messaging(Path(self.temp.name))
        self.owner, self.peer, self.ident = "a" * 32, "b" * 32, "c" * 64
        self.app.routers[self.owner] = Mock()
        self.app.profiles[self.owner] = {"symbol": "account", "color": "#ffffff"}
        self.app.store(
            self.ident, self.owner, self.peer, "in", "Original 🌲", "received"
        )

    def tearDown(self):
        self.app.db.close()
        self.temp.cleanup()

    def test_same_timestamp_keeps_replies_in_insertion_order(self):
        with self.app.db:
            self.app.db.executemany(
                "INSERT INTO messages VALUES (?,?,?,?,?,?,?)",
                [
                    (str(i), self.owner, self.peer, "in", "same", 10, "received")
                    for i in range(120)
                ],
            )
        rows = self.app.history(self.owner)
        self.assertEqual([row["id"] for row in rows[:-1]], [str(i) for i in range(120)])
        window = self.app.history(self.owner, around="60")
        self.assertEqual(
            [row["id"] for row in window], [str(i) for i in range(10, 110)]
        )

    def test_reply_uses_standard_fields_and_persists(self):
        with patch.object(self.app.outbox, "prepare", return_value=None):
            result = self.app.send(self.owner, self.peer, "Reply", reply_to=self.ident)
        row = self.app.history(self.owner)[-1]
        self.assertEqual(row["id"], result["id"])
        self.assertEqual(row["reply"], {"id": self.ident, "quote": "Original 🌲"})
        from RNS.vendor import umsgpack

        fields = umsgpack.unpackb(
            self.app.db.execute(
                "SELECT fields FROM outbox WHERE id=?", (result["id"],)
            ).fetchone()[0]
        )
        self.assertEqual(fields[LXMF.FIELD_REPLY_TO], bytes.fromhex(self.ident))
        self.assertEqual(fields[LXMF.FIELD_REPLY_QUOTE], "Original 🌲".encode())

    def test_other_conversation_or_identity_cannot_be_quoted(self):
        for owner, peer in [(self.owner, "d" * 32), ("e" * 32, self.peer)]:
            self.app.routers[owner] = Mock()
            with self.assertRaises(ValueError):
                self.app.send(owner, peer, "Reply", reply_to=self.ident)

    def test_outgoing_reply_uses_wire_hash_not_local_queue_id(self):
        self.app.db.execute(
            "UPDATE messages SET direction='out' WHERE id=?", (self.ident,)
        )
        wire_hash = "d" * 64
        self.app.db.execute(
            "INSERT INTO sent_messages VALUES (?,?,?,?)",
            (self.ident, self.owner, wire_hash, self.peer),
        )
        with patch.object(
            self.app.outbox, "enqueue", return_value={"id": "new"}
        ) as enqueue:
            self.app.send(self.owner, self.peer, "Reply", reply_to=self.ident)
        self.assertEqual(
            enqueue.call_args.kwargs["extra_fields"][LXMF.FIELD_REPLY_TO],
            bytes.fromhex(wire_hash),
        )

    def test_incoming_quote_survives_archive_export(self):
        from history_archive import export_history

        reply_fields.save(
            self.app.db,
            self.owner,
            self.ident,
            {
                LXMF.FIELD_REPLY_TO: bytes.fromhex("d" * 64),
                LXMF.FIELD_REPLY_QUOTE: b"Earlier message",
            },
        )
        archive = json.loads(export_history(self.app, self.owner))
        self.assertEqual(
            archive["messages"][0]["metadata"]["reply"]["quote"], "Earlier message"
        )

    def test_malformed_wire_fields_are_ignored(self):
        for target, quote in [
            (b"short", b"text"),
            (bytes(32), "text"),
            (bytes(32), b"\xff"),
        ]:
            self.assertIsNone(
                reply_fields.from_fields(
                    {LXMF.FIELD_REPLY_TO: target, LXMF.FIELD_REPLY_QUOTE: quote}
                )
            )

    def test_imported_metadata_is_validated(self):
        self.app.db.execute(
            "INSERT INTO message_metadata VALUES (?,?,?)",
            (
                self.owner,
                self.ident,
                json.dumps({"reply": {"id": "bad", "quote": "text"}}),
            ),
        )
        self.assertIsNone(self.app.history(self.owner)[0]["reply"])


if __name__ == "__main__":
    unittest.main()
