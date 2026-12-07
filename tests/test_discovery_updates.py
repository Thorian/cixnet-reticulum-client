import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from discovery_store import RETENTION_SECONDS, DiscoveryStore
from discovery_updates import DiscoveryUpdates


class DiscoveryUpdateTests(unittest.TestCase):
    def test_multiple_clients_updates_removals_and_journal_overflow(self):
        tracker = DiscoveryUpdates(limit=2)
        entries = {"a": {"address": "a", "received": 1}}
        first = tracker.snapshot(entries)
        self.assertTrue(first["reset"])
        self.assertEqual(tracker.snapshot(entries, first["cursor"])["updated"], [])
        entries["a"] = {"address": "a", "received": 2}
        tracker.changed("a")
        updated = tracker.snapshot(entries, first["cursor"])
        self.assertEqual(updated["updated"][0]["received"], 2)
        del entries["a"]
        tracker.changed("a")
        self.assertEqual(tracker.snapshot(entries, first["cursor"])["removed"], ["a"])
        tracker.changed("b")
        self.assertTrue(tracker.snapshot(entries, first["cursor"])["reset"])
        self.assertFalse(tracker.snapshot(entries, updated["cursor"])["reset"])
        self.assertTrue(
            DiscoveryUpdates().snapshot(entries, updated["cursor"])["reset"]
        )

    def test_saved_discovery_expires_after_48_hours(self):
        with tempfile.TemporaryDirectory() as directory:
            now = time.time()
            store = DiscoveryStore(Path(directory))
            store.remember({"address": "a" * 32, "kind": "node", "received": now})
            with patch(
                "discovery_store.time.time", return_value=now + RETENTION_SECONDS
            ):
                self.assertEqual(len(store.load()), 1)
            with patch(
                "discovery_store.time.time", return_value=now + RETENTION_SECONDS + 1
            ):
                self.assertEqual(store.load(), {})

    def test_runtime_expiry_is_reported_to_polling_clients(self):
        from network import Network

        with tempfile.TemporaryDirectory() as directory:
            network = Network(Path(directory))
            now = time.time()
            network.announces = {
                "old": {"kind": "node", "received": now - RETENTION_SECONDS - 1},
                "fresh": {"kind": "node", "received": now},
                "unknown": {"kind": "unknown", "received": now - 301},
            }
            cursor = network.discovery_updates.snapshot(network.announces)["cursor"]
            change = network.changes(cursor)
            self.assertEqual(set(change["removed"]), {"old", "unknown"})
            self.assertEqual(set(network.announces), {"fresh"})
