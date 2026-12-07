"""Persistent localhost origins for browser bookmarks, with one listening port."""

import base64
import hashlib
import os
import socket
import threading
from collections import OrderedDict
from types import SimpleNamespace
from urllib.parse import urlsplit

from nomadpl.gateway import Gateway, Handler
from nomadpl.http import Limits, Response

DEFAULT_PORT = 8781
LIMITS = Limits(response_body=64 * 1024 * 1024, timeout=600)


class BridgeGateway(Gateway):
    # Windows SO_REUSEADDR lets a second process bind an already active port.
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class BridgeHandler(Handler):
    def _handle(self):
        # Idle browser tabs must not occupy the shared listener's worker slots.
        # Reticulum links remain cached independently of these loopback connections.
        self.close_connection = True
        listener = self.server
        hosts = self.headers.get_all("Host", [])
        try:
            parts = urlsplit("http://" + hosts[0]) if len(hosts) == 1 else None
            host = parts.hostname if parts else None
            known = host and listener.bridge.route(host) is not None
        except ValueError:
            known = False
        if not known:
            self.close_connection = True
            return self._send(Response.text(421, "Unknown ciXnet browser address"))
        # The upstream handler still checks Host, port, Origin and request framing.
        self.server = SimpleNamespace(
            server_address=listener.server_address,
            canonical_host=host,
            limits=LIMITS,
            client=SiteRequest(listener.bridge, host),
        )
        try:
            super()._handle()
        finally:
            self.server = listener


class SiteRequest:
    def __init__(self, bridge, host):
        self.bridge, self.host = bridge, host

    def request(self, request):
        return self.bridge.request(self.host, request)


class ExternalBridge:
    def __init__(self, web, port=None):
        self.web = web
        self.clients = OrderedDict()
        self.active = {}
        self.lock = threading.RLock()
        self.closed = False
        with web.lock:
            web.db.execute(
                "CREATE TABLE IF NOT EXISTS external_routes "
                "(host TEXT PRIMARY KEY,owner TEXT,protocol TEXT,destination TEXT,identify INTEGER)"
            )
            web.db.execute(
                "CREATE TABLE IF NOT EXISTS external_bridge_settings (id INTEGER PRIMARY KEY,port INTEGER)"
            )
            saved = web.db.execute(
                "SELECT port FROM external_bridge_settings WHERE id=1"
            ).fetchone()
            chosen = saved[0] if saved else DEFAULT_PORT if port is None else port
            try:
                self.server = BridgeGateway(("127.0.0.1", chosen), None, limits=LIMITS)
            except OSError as error:
                raise OSError(
                    f"ciXnet browser bridge port {chosen} is unavailable; close the other program using it"
                ) from error
            self.server.bridge = self
            self.server.RequestHandlerClass = BridgeHandler
            web.db.execute(
                "INSERT OR REPLACE INTO external_bridge_settings VALUES (1,?)",
                (self.port,),
            )
            web.db.commit()
        threading.Thread(
            target=self.server.serve_forever, daemon=True, name="ciXnet browser bridge"
        ).start()

    @property
    def port(self):
        return self.server.server_address[1]

    def route(self, host):
        with self.web.lock:
            return self.web.db.execute(
                "SELECT owner,protocol,destination,identify FROM external_routes WHERE host=?",
                (host,),
            ).fetchone()

    def register(self, owner, protocol, destination, name, identify, target):
        suffix = f".{owner}.localhost" if identify else ".localhost"
        host = name + suffix
        with self.lock, self.web.lock:
            previous = self.route(host)
            # Different protocols at the same friendly name need different browser origins.
            if previous and previous[1] != protocol:
                host = name + "." + protocol + suffix
            previous = self.route(host)
            if previous:
                if previous[1] != protocol or previous[3] != int(identify):
                    raise ValueError(
                        "This browser name already belongs to another site"
                    )
                if not identify:
                    # Anonymous origins do not use an identity's private key.
                    owner = previous[0]
                elif previous[0] != owner:
                    raise ValueError("This browser name belongs to another identity")
                if previous[2] != destination:
                    client = self.clients.pop(host, None)
                    if client:
                        client.close()
            self.web.db.execute(
                "INSERT OR REPLACE INTO external_routes VALUES (?,?,?,?,?)",
                (host, owner, protocol, destination, int(identify)),
            )
            self.web.db.commit()
        return {"url": f"http://{host}:{self.port}{target}"}

    def _allowed(self, owner, identify):
        self.web.profiles.get(owner)
        if identify:
            check = getattr(self.web, "require_unlocked", None)
            if check:
                check(owner)

    def _client(self, host):
        import RNS

        from micron_gateway import MicronClient
        from web_services import Client, SourceRecordingClient

        with self.lock:
            owner, protocol, destination, identify = self.route(host)
            self._allowed(owner, identify)
            if self.closed:
                raise ConnectionError("Browser bridge is stopping")
            if host not in self.clients:
                while len(self.clients) >= 16:
                    idle = next(
                        (key for key in self.clients if not self.active.get(key)), None
                    )
                    if idle is None:
                        raise ConnectionError(
                            "All browser connections are busy; try again shortly"
                        )
                    self.clients.pop(idle).close()
                if protocol == "nomadnet":
                    client = MicronClient(self.web, owner, destination, bool(identify))
                else:
                    identity = (
                        RNS.Identity.from_file(
                            str(self.web.profiles.directory / f"{owner}.identity")
                        )
                        if identify
                        else None
                    )
                    if identify and identity is None:
                        raise ValueError("Could not open this identity")
                    client = SourceRecordingClient(
                        Client(destination, identity=identity, limits=LIMITS)
                    )
                    script = (self.web.ui_root / "external-activity.js").read_bytes()
                    digest = (
                        "sha256-"
                        + base64.b64encode(hashlib.sha256(script).digest()).decode()
                    )
                    client.bridge_source = "'" + digest + "'"
                    client.bridge_markup = (
                        f'<script defer src="/_cixnet/external-activity.js" integrity="{digest}"></script>'
                    ).encode()
                self.clients[host] = client
            self.clients.move_to_end(host)
            self.active[host] = self.active.get(host, 0) + 1
            return self.clients[host]

    @staticmethod
    def locked_page():
        return Response(
            423,
            [
                ("Content-Type", "text/html; charset=utf-8"),
                ("Cache-Control", "no-store"),
                (
                    "Content-Security-Policy",
                    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
                ),
                ("X-Content-Type-Options", "nosniff"),
            ],
            b"<!doctype html><meta name=viewport content='width=device-width'><title>ciXnet identity locked</title>"
            b"<body style='font-family:system-ui;max-width:38em;margin:4em auto;padding:1em'>"
            b"<h1>Unlock your identity in ciXnet</h1><p>Then refresh this page to continue.</p></body>",
        )

    def request(self, host, request):
        route = self.route(host)
        if route is None:
            return Response.text(404, "This saved site is no longer available")
        owner, _, _, identify = route
        try:
            self._allowed(owner, identify)
        except (ValueError, KeyError):
            return self.locked_page()
        if (
            request.method == "GET"
            and urlsplit(request.target).path == "/_cixnet/external-activity.js"
        ):
            return Response(
                200,
                [
                    ("Content-Type", "text/javascript; charset=utf-8"),
                    ("Cache-Control", "no-store"),
                    ("X-Content-Type-Options", "nosniff"),
                ],
                (self.web.ui_root / "external-activity.js").read_bytes(),
            )
        try:
            client = self._client(host)
        except (ValueError, KeyError):
            return self.locked_page()
        try:
            try:
                response = client.request(request)
            except (ConnectionError, OSError):
                try:
                    self._allowed(owner, identify)
                except (ValueError, KeyError):
                    return self.locked_page()
                raise
            try:
                self._allowed(owner, identify)
            except (ValueError, KeyError):
                return self.locked_page()
            return response
        finally:
            with self.lock:
                remaining = self.active.get(host, 1) - 1
                if remaining > 0:
                    self.active[host] = remaining
                else:
                    self.active.pop(host, None)

    def revoke(self, owner):
        with self.lock:
            for host in list(self.clients):
                route = self.route(host)
                if route and route[0] == owner:
                    self.clients.pop(host).close()

    def close(self):
        with self.lock:
            self.closed = True
            for client in self.clients.values():
                client.close()
            self.clients.clear()
        self.server.shutdown()
        self.server.server_close()
