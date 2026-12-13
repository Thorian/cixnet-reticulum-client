import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from discovery_store import DiscoveryStore


class DiscoveryRetentionTests(unittest.TestCase):
    def test_refresh_and_overflow_keep_the_most_recent_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            store = DiscoveryStore(Path(directory), limit=2)
            now = time.time()
            for number, offset in ((1, -3), (2, -2), (1, -1), (3, 0)):
                store.remember(
                    {
                        "address": f"{number:032x}",
                        "kind": "node",
                        "received": now + offset,
                    }
                )
            self.assertEqual(set(store.load()), {f"{n:032x}" for n in (1, 3)})
