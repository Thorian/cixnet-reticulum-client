"""External browser origins stay local, isolated, restartable and revocable."""

import http.client
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import test_web_services  # noqa: F401 - configure companion package paths
from nomadpl.http import Response

from profiles import ProfileStore
from web_services import WebServices


class ExternalBrowserTests(unittest.TestCase):
    def test_binary_download_exceeding_old_16mb_limit_completes(self):
        from urllib.parse import urlsplit

        body = b"x" * (17 * 1024 * 1024)
        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
            patch("web_services.Client") as factory,
        ):
            factory.return_value.request.return_value = Response(
                200,
                [
                    ("Content-Type", "application/octet-stream"),
                    ("Content-Disposition", 'attachment; filename="large.bin"'),
                ],
                body,
            )
            profiles = ProfileStore(directory)
            owner = profiles.create("Download test")["id"]
            web = WebServices(profiles)
            url = web.gateway(owner, "nomadpl://" + "a" * 32 + "/large.bin")
            parts = urlsplit(url)
            connection = http.client.HTTPConnection("127.0.0.1", parts.port, timeout=10)
            try:
                connection.request("GET", "/large.bin", headers={"Host": parts.netloc})
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(response.read(), body)
                self.assertEqual(
                    factory.call_args.kwargs["limits"].response_body, 64 * 1024 * 1024
                )
            finally:
                connection.close()
                for gateway, _ in web.gateways.values():
                    gateway.shutdown()
                    gateway.server_close()
                web.db.close()

    def test_named_gateway_boundaries_and_saved_port(self):
        from urllib.parse import urlsplit

        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
            patch("web_services.Client") as factory,
        ):
            factory.return_value.request.return_value = Response(
                200, [("Content-Type", "text/html")], b"<h1>Local bridge</h1>"
            )
            profiles = ProfileStore(directory)
            owner = profiles.create("First")["id"]
            other = profiles.create("Second")["id"]
            web = WebServices(profiles)
            web.start_external(port=0)
            locked = set()

            def require_unlocked(identity):
                if identity in locked:
                    raise ValueError("Locked")

            web.require_unlocked = require_unlocked
            canonical = "nomadpl://" + "a" * 32 + "/guide/"
            with patch.object(web, "canonical", return_value=canonical):
                url = web.external(owner, "nomadpl://home.cix/guide/", True)["url"]
                second = web.external(other, "nomadpl://home.cix/guide/", True)["url"]
            parts = urlsplit(url)
            self.assertEqual(parts.hostname, f"home.cix.{owner}.localhost")
            self.assertEqual(parts.port, urlsplit(second).port)
            self.assertNotEqual(parts.hostname, urlsplit(second).hostname)
            connection = http.client.HTTPConnection("127.0.0.1", parts.port, timeout=5)

            def request(headers):
                connection.request(
                    "GET", "/guide/", headers={"Host": parts.netloc, **headers}
                )
                response = connection.getresponse()
                return response.status, response.read()

            try:
                status, body = request({})
                self.assertEqual(status, 200)
                self.assertIn(b"<h1>Local bridge</h1>", body)
                self.assertIn(b'src="/_cixnet/external-activity.js"', body)
                self.assertIn(b'integrity="sha256-', body)
                self.assertEqual(
                    request({"Origin": "https://unrelated.example"})[0], 403
                )
                self.assertEqual(
                    request({"Host": "wrong.localhost:" + str(parts.port)})[0], 421
                )
                locked.add(owner)
                web.close_identity(owner)
                self.assertEqual(request({})[0], 423)
                locked.clear()
                self.assertEqual(request({})[0], 200)
            finally:
                connection.close()
                web.external_bridge.close()
                web.db.close()
            restored = WebServices(profiles)
            restored.require_unlocked = require_unlocked
            try:
                restored.restore_external()
                self.assertEqual(restored.external_bridge.port, parts.port)
                # A stored browser bookmark works without calling external() again.
                connection = http.client.HTTPConnection(
                    "127.0.0.1", parts.port, timeout=5
                )
                status, body = request({})
                self.assertEqual(status, 200)
                self.assertIn(b"<h1>Local bridge</h1>", body)
                self.assertIn(b'src="/_cixnet/external-activity.js"', body)
                self.assertIn(b'integrity="sha256-', body)
            finally:
                connection.close()
                restored.external_bridge.close()
                restored.db.close()

    def test_one_listener_keeps_many_bookmarks_without_opening_links(self):
        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
            patch("web_services.Client") as factory,
        ):
            profiles = ProfileStore(directory)
            owner = profiles.create("Bookmarks")["id"]
            web = WebServices(profiles)
            bridge = web.start_external(port=0)
            try:
                for number in range(40):
                    result = web.external(owner, f"nomadpl://{number:032x}/guide/")
                    self.assertIn(f":{bridge.port}/guide/", result["url"])
                self.assertEqual(
                    web.db.execute("SELECT count(*) FROM external_routes").fetchone()[
                        0
                    ],
                    40,
                )
                self.assertEqual(len(bridge.clients), 0)
                factory.assert_not_called()
                factory.return_value.request.return_value = Response.text(200, "Ready")
                connection = http.client.HTTPConnection(
                    "127.0.0.1", bridge.port, timeout=5
                )
                try:
                    for number in range(40):
                        connection.request(
                            "GET",
                            "/guide/",
                            headers={"Host": f"{number:032x}.localhost:{bridge.port}"},
                        )
                        response = connection.getresponse()
                        self.assertEqual(response.getheader("Connection"), "close")
                        self.assertEqual(
                            (response.status, response.read()), (200, b"Ready")
                        )
                    self.assertEqual(bridge.active, {})
                    self.assertEqual(len(bridge.clients), 16)
                    self.assertGreaterEqual(factory.return_value.close.call_count, 24)
                finally:
                    connection.close()
                blocked = WebServices(profiles)
                try:
                    with self.assertRaises(OSError):
                        blocked.restore_external()
                    self.assertEqual(
                        blocked.db.execute(
                            "SELECT port FROM external_bridge_settings WHERE id=1"
                        ).fetchone()[0],
                        bridge.port,
                    )
                finally:
                    blocked.db.close()
            finally:
                bridge.close()
                web.db.close()

    def test_bridge_rejects_non_network_and_invalid_hostnames(self):
        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
        ):
            profiles = ProfileStore(directory)
            owner = profiles.create("First")["id"]
            web = WebServices(profiles)
            for value in [
                "https://example.com",
                "file:///secret",
                "nomadpl://user@home.cix/",
                "nomadpl://-home.cix/",
                "nomadpl://home..cix/",
                "nomadpl://home.cix:80/",
            ]:
                with self.subTest(value=value), self.assertRaises(ValueError):
                    web.external(owner, value)
            web.db.close()


if __name__ == "__main__":
    unittest.main()


class NativeExternalBrowserTests(unittest.TestCase):
    def test_native_bookmark_reopens_after_restart_without_app_navigation(self):
        from urllib.parse import urlsplit

        from nomad_browser import resolve_url

        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
        ):
            profiles = ProfileStore(directory)
            owner = profiles.create("Native bookmarks")["id"]
            web = WebServices(profiles)
            web.native = Mock()
            web.native._validate_url.side_effect = resolve_url
            web.start_external(port=0)
            value = "a" * 32 + ":/page/index.mu"
            url = web.external(owner, value, True)["url"]
            parts = urlsplit(url)
            self.assertEqual(parts.hostname, "a" * 32 + f".{owner}.localhost")
            web.external_bridge.close()
            web.db.close()
            restored = WebServices(profiles)
            restored.native = Mock()
            try:
                restored.restore_external()
                connection = http.client.HTTPConnection(
                    "127.0.0.1", parts.port, timeout=5
                )
                connection.request(
                    "GET", "/page/index.mu", headers={"Host": parts.netloc}
                )
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertIn(b"micron-external.js", response.read())
                restored.native.open.assert_not_called()
                self.assertEqual(restored.external_bridge.port, parts.port)
            finally:
                connection.close()
                restored.external_bridge.close()
                restored.db.close()

    def test_native_shell_assets_forms_downloads_and_revocation(self):
        import json
        from urllib.parse import urlsplit

        from nomad_browser import resolve_url

        with (
            tempfile.TemporaryDirectory() as directory,
            patch("web_services.Discovery.start"),
        ):
            profiles = ProfileStore(directory)
            owner = profiles.create("Native bridge")["id"]
            web = WebServices(profiles)
            web.native = Mock()
            web.native._validate_url.side_effect = resolve_url
            address = "a" * 32 + ":/page/index.mu"
            web.native.open.return_value = {"id": "job"}
            web.native.status.return_value = {
                "phase": "done",
                "url": address,
                "source": ">Hello",
                "download": None,
            }
            web.start_external(port=0)
            locked = set()

            def require_unlocked(identity):
                if identity in locked:
                    raise ValueError("Locked")

            web.require_unlocked = require_unlocked
            result = web.external(owner, address, True)
            parts = urlsplit(result["url"])
            connection = http.client.HTTPConnection("127.0.0.1", parts.port, timeout=5)

            def request(method, path, body=None, extra=None):
                headers = {"Host": parts.netloc, **(extra or {})}
                connection.request(method, path, body, headers)
                response = connection.getresponse()
                return response.status, response.read(), response

            try:
                status, body, response = request("GET", "/page/index.mu")
                self.assertEqual(status, 200)
                self.assertIn(b"micron-external.js", body)
                self.assertIn(
                    "script-src 'self'", response.getheader("Content-Security-Policy")
                )
                self.assertEqual(request("GET", "/_cixnet/micron.js")[0], 200)
                self.assertEqual(request("GET", "/_cixnet/../http_api.py")[0], 404)
                payload = json.dumps({"url": address, "data": {"field_name": "Ada"}})
                status, body, _ = request(
                    "POST",
                    "/_cixnet/page",
                    payload,
                    {"Content-Type": "application/json"},
                )
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)["source"], ">Hello")
                web.native.open.assert_called_with(
                    owner,
                    address,
                    data={"field_name": "Ada"},
                    identify=True,
                    session=unittest.mock.ANY,
                )
                web.native.cancel.assert_called_with(owner, "job")
                web.native.status.return_value["download"] = {"name": "test.bin"}
                web.native.download.return_value = ("test.bin", b"abc")
                self.assertEqual(
                    json.loads(
                        request(
                            "POST",
                            "/_cixnet/page",
                            payload,
                            {"Content-Type": "application/json"},
                        )[1]
                    )["bytes"],
                    "YWJj",
                )
                self.assertEqual(
                    request(
                        "GET",
                        "/page/index.mu",
                        extra={"Origin": "https://evil.example"},
                    )[0],
                    403,
                )
                self.assertEqual(request("POST", "/_cixnet/page", payload)[0], 415)
                locked.add(owner)
                web.close_identity(owner)
                self.assertEqual(request("GET", "/page/index.mu")[0], 423)
            finally:
                connection.close()
                web.close_identity(owner)
                web.external_bridge.close()
                web.db.close()
