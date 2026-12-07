import sys
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from memory_info import memory_info


class MemoryInfoTests(unittest.TestCase):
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
