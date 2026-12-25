"""Android loopback access requires an app-private capability and mutation token."""

import http.client
import sys
import threading
import unittest
from http.server import HTTPServer
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent))
from unittest.mock import Mock, patch

import test_web_services  # noqa: F401 - companion dependency paths

from http_api import Application, Handler


class PrivateApiTests(unittest.TestCase):
    def test_unread_refresh_does_not_load_history_or_activate_router(self):
        app = Application.__new__(Application)
        app.profiles = Mock()
        app.profiles.get.return_value = {"id": "owner"}
        app.protection = Mock()
        app.messaging = Mock()
        app.messaging.preferences.all.return_value = {"peer": {"unread": 2}}
        result = app.post("/api/messaging/history", {"owner": "owner", "unread_only": True})
        self.assertEqual(result, {"preferences": {"peer": {"unread": 2}}})
        app.messaging.history.assert_not_called()
        app.messaging.activate.assert_not_called()

    def test_history_reuses_saved_peer_names_between_discovery_refreshes(self):
        app = Application.__new__(Application)
        app.profiles = Mock()
        app.profiles.get.return_value = {"id": "owner"}
        app.protection = Mock()
        app.network = Mock()
        app.network.status.return_value = {"announces": []}
        app.messaging = Mock()
        app.messaging.routers = {"owner": (Mock(), Mock())}
        app.peer_names_refreshed = 0
        with patch("http_api.time.monotonic", side_effect=[100, 102, 131]):
            for _ in range(3):
                app.post("/api/messaging/history", {"owner": "owner"})
        self.assertEqual(app.network.status.call_count, 2)
        self.assertEqual(app.messaging.history.call_count, 3)

    def test_private_reads_and_writes_reject_other_local_apps(self):
        server = HTTPServer(("127.0.0.1", 0), Handler)
        host = "127.0.0.1:" + str(server.server_port)
        server.application = SimpleNamespace(
            host=host,
            origin="http://" + host,
            access_key="private-test-key",
            token="mutation-test-token",
            ui_root=Path(__file__).parent,
            get=lambda path: {"token": "mutation-test-token"},
            post=lambda path, body: {"accepted": True},
        )
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        connection = http.client.HTTPConnection("127.0.0.1", server.server_port)

        def request(method, headers=None):
            connection.request(
                method,
                "/api/state",
                body="{}" if method == "POST" else None,
                headers=headers or {},
            )
            response = connection.getresponse()
            response.read()
            policy = response.getheader("Content-Security-Policy")
            self.assertIn("media-src 'self' blob:", policy)
            self.assertIn("script-src 'self';", policy)
            return response.status

        try:
            self.assertEqual(request("GET"), 403)
            self.assertEqual(request("GET", {"Authorization": "Bearer wrong"}), 403)
            private = {"Authorization": "Bearer private-test-key"}
            self.assertEqual(request("GET", private), 200)
            self.assertEqual(request("POST", private), 403)
            mutation = {**private, "X-Cixnet-Token": "mutation-test-token"}
            self.assertEqual(request("POST", mutation), 200)
            self.assertEqual(
                request("POST", {**mutation, "Origin": "https://other.example"}), 403
            )
        finally:
            connection.close()
            server.shutdown()
            server.server_close()
            worker.join()
