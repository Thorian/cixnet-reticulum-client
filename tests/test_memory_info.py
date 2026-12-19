import sys
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from memory_info import memory_info, receiver_threads


class MemoryInfoTests(unittest.TestCase):
    def test_thread_snapshot_matches_native_thread_without_local_values(self):
        private_value = "must not appear in diagnostics"
        current = next(
            row for row in receiver_threads() if row["id"] == threading.get_native_id()
        )
        self.assertTrue(
            any("test_thread_snapshot" in line for line in current["stack"])
        )
        self.assertNotIn(private_value, str(current))

    def test_shared_source_bytes_are_counted_once(self):
        body = b"saved document"
        client = SimpleNamespace(
            lock=threading.Lock(),
            sources={"/": body},
            source_versions={"v": ("/", body)},
        )
        app = SimpleNamespace(
            network=SimpleNamespace(lock=threading.Lock(), announces={"a": {}}),
            web=SimpleNamespace(
                lock=threading.Lock(),
                gateways={"a": (SimpleNamespace(client=client), "host")},
                external_bridge=None,
            ),
            browser=SimpleNamespace(
                lock=threading.Lock(),
                jobs={"a": {"file_data": b"123"}},
                links={"a": {}},
            ),
        )
        result = memory_info(app)
        self.assertEqual(result["source_bytes"], len(body))
        self.assertEqual(result["discovered"], 1)
        self.assertEqual(result["download_bytes"], 3)
        self.assertEqual(result["site_connections"], 1)

        # The external browser also serves Micron pages without an HTML cache.
        app.web.external_bridge = SimpleNamespace(
            lock=threading.Lock(),
            clients={"page": SimpleNamespace(lock=threading.Lock())},
            active={"page": 1},
        )
        result = memory_info(app)
        self.assertEqual(result["site_connections"], 2)
        self.assertEqual(result["source_bytes"], len(body))
        self.assertEqual(result["active_bridge_requests"], 1)
