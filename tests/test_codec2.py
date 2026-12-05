"""WebAssembly execution permission stays confined to the Codec2 worker."""

import http.client
import sys
import tempfile
import threading
import unittest
from http.server import HTTPServer
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from http_api import Handler


class Codec2PolicyTests(unittest.TestCase):
    def test_only_decoder_worker_can_compile_webassembly(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for filename in ("index.html", "codec2-worker.js"):
                (root / filename).write_text("test")
            server = HTTPServer(("127.0.0.1", 0), Handler)
            server.application = SimpleNamespace(
                ui_root=root, host=f"127.0.0.1:{server.server_port}", access_key=None
            )
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                for filename in ("index.html", "codec2-worker.js"):
                    connection = http.client.HTTPConnection(
                        "127.0.0.1", server.server_port
                    )
                    connection.request("GET", "/" + filename)
                    response = connection.getresponse()
                    self.assertEqual(response.status, 200)
                    policy = response.getheader("Content-Security-Policy")
                    self.assertEqual(
                        "'wasm-unsafe-eval'" in policy, filename == "codec2-worker.js"
                    )
                    self.assertNotIn("'unsafe-eval'", policy)
                    response.read()
                    connection.close()
            finally:
                server.shutdown()
                server.server_close()
                worker.join(timeout=2)
