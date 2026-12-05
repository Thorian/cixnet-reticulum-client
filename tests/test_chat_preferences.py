"""Chat settings persist without silencing delivery or losing unread arrivals."""

import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import test_core  # noqa: F401

from messaging import Messaging


class ChatPreferenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name)
        self.app = Messaging(self.path)
        self.owner, self.peer = "a" * 32, "b" * 32

    def tearDown(self):
        self.app.db.close()
        self.temp.cleanup()

    def incoming(self, number):
        event = Mock(
            signature_validated=True,
            fields={},
            hash=number.to_bytes(32, "big"),
            source_hash=bytes.fromhex(self.peer),
        )
        event.content_as_string.return_value = "Hello"
        self.app.receive(self.owner, event)
        return event.hash.hex()

    def test_muted_messages_are_saved_and_counted_but_do_not_notify(self):
        self.app.on_message = Mock()
        self.app.preferences.update(
            self.owner, self.peer, {"muted_until": time.time() + 3600}
        )
        self.incoming(1)
        self.app.on_message.assert_not_called()
        self.assertEqual(len(self.app.history(self.owner)), 1)
        self.assertEqual(self.app.preferences.all(self.owner)[self.peer]["unread"], 1)
        with patch("chat_preferences.time.time", return_value=time.time() + 7200):
            self.incoming(2)
        self.app.on_message.assert_called_once()

    def test_settings_survive_restart_and_are_identity_scoped(self):
        self.app.preferences.update(
            self.owner, self.peer, {"muted_until": -1, "color": "rose"}
        )
        self.app.db.close()
        self.app = Messaging(self.path)
        self.assertEqual(
            self.app.preferences.all(self.owner)[self.peer]["color"], "rose"
        )
        self.assertTrue(self.app.preferences.muted(self.owner, self.peer))
        self.assertFalse(self.app.preferences.muted("f" * 32, self.peer))
        self.app.preferences.update(
            self.owner, self.peer, {"muted_until": 0, "color": ""}
        )
        self.assertFalse(self.app.preferences.muted(self.owner, self.peer))

    def test_invalid_settings_do_not_partially_save(self):
        for changes in (
            {"color": "red; script"},
            {"color": "sky", "muted_until": float("nan")},
            {"muted_until": True},
            {"muted_until": time.time() + 999999},
        ):
            with self.assertRaises(ValueError):
                self.app.preferences.update(self.owner, self.peer, changes)
        self.assertEqual(self.app.preferences.all(self.owner), {})

    def test_read_marker_stops_at_selected_arrival_and_duplicates_stay_read(self):
        first = self.incoming(1)
        second = self.incoming(2)
        self.app.preferences.read(self.owner, self.peer, first)
        result = self.app.preferences.all(self.owner)[self.peer]
        self.assertEqual((result["unread"], result["latest_unread"]), (1, second))
        self.app.preferences.read(self.owner, self.peer, second)
        self.incoming(1)
        self.app.db.close()
        self.app = Messaging(self.path)
        self.assertEqual(self.app.preferences.all(self.owner)[self.peer]["unread"], 0)
        with self.assertRaises(ValueError):
            self.app.preferences.read("e" * 32, self.peer, second)
        with self.assertRaises(ValueError):
            self.app.preferences.read(self.owner, "e" * 32, second)

    def test_deleted_arrivals_do_not_make_later_messages_look_read(self):
        ident = self.incoming(1)
        self.app.preferences.read(self.owner, self.peer, ident)
        self.app.conversations.delete(self.owner, self.peer)
        self.incoming(2)
        self.assertEqual(self.app.preferences.all(self.owner)[self.peer]["unread"], 1)

    def test_migration_starts_existing_history_read(self):
        self.incoming(1)
        self.app.db.execute("DROP TABLE chat_preferences")
        self.app.db.execute("DROP TABLE chat_arrivals")
        self.app.db.commit()
        self.app.db.close()
        self.app = Messaging(self.path)
        self.assertEqual(self.app.preferences.all(self.owner)[self.peer]["unread"], 0)
        self.incoming(2)
        self.assertEqual(self.app.preferences.all(self.owner)[self.peer]["unread"], 1)

    def test_debug_info_reports_current_route_without_requesting_one(self):
        self.incoming(1)
        with (
            patch("conversation_tools.RNS.Transport.has_path", return_value=True),
            patch("conversation_tools.RNS.Transport.hops_to", return_value=3),
            patch("conversation_tools.RNS.Transport.next_hop", return_value=b"n" * 16),
            patch(
                "conversation_tools.RNS.Transport.next_hop_interface",
                return_value="TCP gateway",
            ),
        ):
            result = self.app.conversations.info(self.owner, self.peer)
        self.assertEqual(
            (result["hops"], result["interface"], result["received"]),
            (3, "TCP gateway", 1),
        )
        with patch("conversation_tools.RNS.Transport.has_path", return_value=False):
            self.assertIsNone(
                self.app.conversations.info(self.owner, self.peer)["hops"]
            )


if __name__ == "__main__":
    unittest.main()
