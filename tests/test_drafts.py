import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from messaging import Messaging


class DraftTests(unittest.TestCase):
    def test_conversation_search_returns_each_hit_only_for_that_identity_and_peer(self):
        with tempfile.TemporaryDirectory() as directory:
            app = Messaging(Path(directory))
            peer = "a" * 32
            try:
                for ident, owner, target, content in (
                    ("one", "first", peer, "Meeting 100%_"),
                    ("two", "first", peer, "Another meeting 100%_"),
                    ("other-peer", "first", "b" * 32, "Meeting 100%_"),
                    ("other-owner", "second", peer, "Meeting 100%_"),
                ):
                    app.store(ident, owner, target, "in", content, "received")
                self.assertEqual(
                    {row["id"] for row in app.search("first", "100%_", peer)},
                    {"one", "two"},
                )
                self.assertEqual(app.search("first", "' OR 1=1 --", peer), [])
                for number in range(510):
                    app.db.execute(
                        "INSERT INTO messages VALUES(?,?,?,?,?,?,?)",
                        (
                            f"many-{number}",
                            "first",
                            peer,
                            "in",
                            "hit",
                            number,
                            "received",
                        ),
                    )
                self.assertEqual(len(app.search("first", "hit", peer)), 501)
            finally:
                app.db.close()

    def test_restart_keeps_separate_identity_and_room_drafts(self):
        with tempfile.TemporaryDirectory() as directory:
            app = Messaging(Path(directory))
            peer = "a" * 32
            key = json.dumps(["first", peer])
            room = json.dumps(["first", peer, "general"])
            app.drafts.save("first", key, "Unsent conversation")
            app.drafts.save("first", room, "Unsent room")
            app.db.close()
            app = Messaging(Path(directory))
            try:
                self.assertEqual(app.drafts.get("first", key), "Unsent conversation")
                self.assertEqual(app.drafts.get("first", room), "Unsent room")
                self.assertEqual(
                    app.drafts.get("second", json.dumps(["second", peer])), ""
                )
                with self.assertRaises(ValueError):
                    app.drafts.get("second", key)
                app.drafts.save("first", key, "")
                self.assertEqual(app.drafts.get("first", key), "")
                self.assertEqual(app.drafts.get("first", room), "Unsent room")
            finally:
                app.db.close()

    def test_invalid_and_oversized_drafts_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            app = Messaging(Path(directory))
            try:
                for key in (
                    None,
                    "null",
                    "{}",
                    "[]",
                    '["first",null]',
                    '["first","bad"]',
                ):
                    with self.subTest(key=key), self.assertRaises(ValueError):
                        app.drafts.save("first", key, "text")
                with self.assertRaises(ValueError):
                    app.drafts.save(
                        "first", json.dumps(["first", "a" * 32]), "é" * 32769
                    )
            finally:
                app.db.close()
