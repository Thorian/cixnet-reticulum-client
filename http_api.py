"""Loopback development API. HTTP concerns stay separate from domain services."""

import base64
import json
import logging
import secrets
import time
import webbrowser
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import quote

from attachments import from_upload, image_type
from history_archive import MAX_BYTES, export_history, import_history
from nomad_browser import NomadBrowser
from profile_backup import export_profile, restore_profile
from protection import IdentityProtection
from web_services import WebServices


@dataclass
class IdentityDownload:
    filename: str
    data: bytes
    content_type: str = "application/octet-stream"


class Application:
    """Explicit routing makes supported operations easy to audit and test."""

    def __init__(self, profiles, network, messaging, ui_root, port, no_local=False):
        """Connect the HTTP boundary to identity, messaging and browser services."""
        from updates import Updates

        self.updates = Updates(profiles)
        self.profiles = profiles
        self.network = network
        self.messaging = messaging
        self.ui_root = ui_root
        self.host = f"127.0.0.1:{port}"
        self.origin = f"http://{self.host}"
        self.token = secrets.token_urlsafe(32)
        self.no_local = no_local
        self.open_browser = webbrowser.open
        self.access_key = None
        self.peer_names_refreshed = 0
        self.protection = IdentityProtection(profiles.directory)
        self.web = WebServices(profiles, parent_origin=self.origin, ui_root=ui_root)
        self.browser = NomadBrowser(profiles, self.web)
        self.web.native = self.browser
        self.web.require_unlocked = self.protection.require_unlocked
        try:
            self.web.restore_external()
        except OSError:
            logging.exception("Could not restore the external browser bridge")
        from groups import Groups

        self.groups = Groups(profiles, network)
        from auto_lora import AutomaticLoRa

        self.auto_lora = AutomaticLoRa(profiles, network, no_local)
        self.network.on_destination = self.messaging.outbox.path_available
        from fallback import FallbackGateway

        self.fallback = FallbackGateway(network)
        self.fallback.configure(profiles.read()["settings"])
        from pairing import Pairing

        self.pairing = Pairing(self)

    def get(self, path):
        """Return the requested read-only API view for the local client."""
        if path == "/api/updates":
            return self.updates.status()
        if path == "/api/pairing/status":
            return self.pairing.status()
        if getattr(self, "pairing", None) and self.pairing.remote is not None:
            return self.pairing.proxy(path)
        if path == "/api/state":
            state = self.profiles.read()
            counts = self.messaging.message_counts()
            return {
                **state,
                "profiles": [
                    {
                        **profile,
                        **self.protection.status(profile["id"]),
                        "message_count": counts.get(profile["id"], 0)
                        if not self.protection.status(profile["id"])["locked"]
                        else 0,
                    }
                    for profile in state["profiles"]
                ],
                "token": self.token,
                "core": "available",
                "transport": self.network.status()["phase"],
                "messaging": "available",
            }
        if path in ("/api/network", "/api/network/status"):
            return {
                **(
                    self.network.status()
                    if path == "/api/network"
                    else self.network.status(include_announces=False)
                ),
                "updates": self.updates.status(),
                "autoLora": self.auto_lora.status(),
            }
        raise KeyError(path)

    def post(self, path, body):
        """Apply local UI operations, enforcing identity locks before private access."""
        if path == "/api/activity":
            self.network.user_activity()
            if getattr(self, "pairing", None) and self.pairing.remote is not None:
                return self.pairing.proxy(path, body)
            return {"ok": True}
        if path == "/api/network/changes":
            return {
                **self.get("/api/network/status"),
                "discovery": self.network.changes(body.get("cursor")),
            }
        if path == "/api/debug/memory":
            from memory_info import memory_info

            if body.get("sampleThreads") is True:
                from thread_activity import start

                start()

            return memory_info(self)
        if path == "/api/updates/check":
            import threading

            threading.Thread(
                target=self.updates.check, kwargs={"manual": True}, daemon=True
            ).start()
            return self.updates.status()
        if path == "/api/updates/dismiss":
            return self.updates.dismiss()
        if path == "/api/updates/download":
            return self.updates.download()
        if path == "/api/updates/install":
            return self.updates.install()
        if path.startswith("/api/pairing/"):
            return self._post_pairing(path, body)
        if getattr(self, "pairing", None) and self.pairing.remote is not None:
            return self.pairing.proxy(path, body)
        if path.startswith("/api/identity/protection/"):
            profile = self.profiles.get(body.get("owner"))
            action = path.rsplit("/", 1)[1]
            if action == "status":
                return self.protection.status(profile["id"])
            if action == "result":
                return self.protection.result(profile["id"], body.get("job"))
            return self.protection.begin(profile, action)
        if path == "/api/identity/lock":
            profile = self.profiles.get(body.get("owner"))
            self.protection.close(profile["id"])
            self.web.close_identity(profile["id"])
            return {"ok": True}
        owner = body.get("owner")
        if isinstance(owner, str):
            self.protection.require_unlocked(owner)
        if path.startswith("/api/radio/"):
            return self._post_radio(path, body)
        if path.startswith("/api/groups/"):
            return self._post_groups(path, body)
        if path.startswith("/api/stations/"):
            return self._post_stations(path, body)
        if path in (
            "/api/identity/export",
            "/api/identity/update",
            "/api/identity/rename",
        ):
            self.protection.require_unlocked(body.get("id"))
        if path == "/api/messaging/sync":
            profile = self.profiles.get(body.get("owner"))
            self.messaging.activate(profile)
            return self.messaging.outbox.request_sync(profile["id"])
        if path == "/api/messaging/cancel":
            profile = self.profiles.get(body.get("owner"))
            return self.messaging.outbox.cancel(profile["id"], body.get("id"))
        if path.startswith(("/api/dns/", "/api/browser/")):
            return self._post_browser(path, body)
        if path.startswith(("/api/backup/", "/api/history/")):
            return self._post_archives(path, body)
        if path.startswith("/api/identity/"):
            return self._post_identity(path, body)
        if path == "/api/settings/discovery/scan":
            discovery = getattr(self, "local_discovery", None)
            if discovery is None:
                return {
                    "ok": True,
                    "message": "Local discovery runs continuously on desktop",
                }
            discovery.scan()
            return {"ok": True}
        if path == "/api/settings":
            return self._post_settings(path, body)
        if path == "/api/identities/announce":
            for profile in self.profiles.read()["profiles"]:
                self.messaging.activate(profile)
                self.messaging.announce(profile["id"])
            return {"ok": True}
        if path == "/api/messaging/attachment":
            profile = self.profiles.get(body.get("owner"))
            name, data, image = self.messaging.attachment(
                profile["id"], body.get("message"), body.get("position")
            )
            kind = image_type(data) if image else None
            return IdentityDownload(
                name,
                data,
                kind[1]
                if kind
                else "audio/ogg"
                if data.startswith(b"OggS") and b"OpusHead" in data[:256]
                else "application/octet-stream",
            )
        if path == "/api/network/start":
            settings = self.profiles.read()["settings"]
            if self.network.phase != "running":
                self.network.transport_enabled = settings.get("transportEnabled", False)
            self.network.start(
                settings["localDiscovery"] and not self.no_local,
                settings["interfaces"],
                settings.get("localOptions", {}),
            )
            return self.network.status()
        if path.startswith("/api/messaging/"):
            return self._post_messages(path, body)
        raise KeyError(path)

    def _post_groups(self, path, body):
        """Handle group membership, messages and room discovery."""
        owner = body.get("owner")
        if path.startswith("/api/groups/"):
            self.profiles.get(owner)
            self.protection.require_unlocked(owner)
            if path == "/api/groups/status":
                return self.groups.status(
                    owner,
                    body.get("hub"),
                    body.get("room"),
                    directory=body.get("directory", True) is True,
                    read=body.get("read") is True,
                )
            if path == "/api/groups/fetch":
                return self.groups.catalog.start(owner, body.get("hubs"))
            if path == "/api/groups/fetch-cancel":
                return self.groups.catalog.cancel(owner)
            if path == "/api/groups/connect":
                return self.groups.connect(owner, body.get("hub"), body.get("name"))
            if path == "/api/groups/action":
                return self.groups.action(
                    owner,
                    body.get("hub"),
                    body.get("action"),
                    body.get("room"),
                    body.get("text"),
                )
        raise KeyError(path)

    def _post_browser(self, path, body):
        """Handle DNS, page navigation, source and bookmarks."""
        if path == "/api/dns/list":
            return self.web.servers(body.get("owner"))
        if path == "/api/dns/save":
            return self.web.save(
                body.get("owner"),
                body.get("suffix"),
                body.get("address"),
                body.get("remove", False),
            )
        if path == "/api/browser/external":
            if type(body.get("launch", False)) is not bool:
                raise ValueError("Launch must be true or false")
            result = self.web.external(
                body.get("owner"), body.get("url"), body.get("identify", False)
            )
            result["launched"] = (
                bool(self.open_browser(result["url"])) if body.get("launch") else False
            )
            return result
        if path == "/api/browser/source":
            return {
                "source": self.web.source(
                    body.get("owner"),
                    body.get("url"),
                    body.get("identify", False),
                    body.get("source_id"),
                )
            }
        if path == "/api/browser/identify":
            return self.browser.page_identity(
                body.get("owner"),
                body.get("url"),
                body.get("identify"),
                body.get("base"),
            )
        if path == "/api/browser/open":
            return self.browser.open(
                body.get("owner"),
                body.get("url"),
                body.get("base"),
                body.get("data"),
                body.get("identify", False),
                body.get("source", False),
                body.get("max_bytes"),
            )
        if path == "/api/browser/status":
            return self.browser.status(body.get("owner"), body.get("id"))
        if path == "/api/browser/cancel":
            return self.browser.cancel(body.get("owner"), body.get("id"))
        if path == "/api/browser/download":
            name, data = self.browser.download(body.get("owner"), body.get("id"))
            return IdentityDownload(name, data)
        if path == "/api/browser/bookmarks":
            return {"bookmarks": self.browser.bookmarks(body.get("owner"))}
        if path == "/api/browser/bookmark":
            return {
                "bookmarks": self.browser.bookmark(
                    body.get("owner"),
                    body.get("url"),
                    body.get("name"),
                    body.get("remove", False),
                )
            }
        raise KeyError(path)

    def _post_archives(self, path, body):
        """Import and export identity backups and message history."""
        if path == "/api/backup/export":
            profile = self.profiles.get(body.get("owner"))
            self.protection.require_unlocked(profile["id"])
            return IdentityDownload(
                f"cixnet-{profile['id']}-backup.json",
                export_profile(self, profile["id"]),
            )
        if path == "/api/backup/import":
            return restore_profile(
                self, body.get("archive"), body.get("restore_settings", False)
            )
        if path in ("/api/history/export", "/api/history/import"):
            profile = self.profiles.get(body.get("owner"))
            self.protection.require_unlocked(profile["id"])
            if path.endswith("/export"):
                return IdentityDownload(
                    f"cixnet-{profile['id']}-history.json",
                    export_history(self.messaging, profile["id"]),
                )
            return import_history(self.messaging, profile["id"], body.get("archive"))
        raise KeyError(path)

    def _post_identity(self, path, body):
        """Create, import, export and edit identities."""
        if path == "/api/identity/create":
            profile = self.profiles.create(body.get("nickname"))
            self.messaging.activate(profile)
            self.messaging.announce(profile["id"])
            return profile
        if path == "/api/identity/import":
            encoded = body.get("file")
            if not isinstance(encoded, str):
                raise ValueError("Choose a private identity file")
            private_bytes = base64.b64decode(encoded, validate=True)
            profile = self.profiles.create(body.get("nickname"), private_bytes)
            self.messaging.activate(profile)
            self.messaging.announce(profile["id"])
            return profile
        if path == "/api/identity/export":
            profile = self.profiles.get(body.get("id"))
            return IdentityDownload(
                f"cixnet-{profile['id']}.identity", self.profiles.export(profile["id"])
            )
        if path == "/api/identity/update":
            profile = self.profiles.update(body.get("id"), body)
            if profile["id"] in self.messaging.routers:
                self.messaging.activate(profile)
                self.messaging.announce(profile["id"])
            return profile
        if path == "/api/identity/rename":
            return self.profiles.rename(body.get("id"), body.get("nickname"))
        raise KeyError(path)

    def _post_settings(self, path, body):
        """Apply settings and restore saved values if interface changes fail."""
        if path == "/api/settings":
            if self.auto_lora.mode:
                self.auto_lora.stop()
            previous = self.profiles.read()["settings"]
            self.profiles.save_settings(body)
            try:
                self.network.apply_interfaces(
                    body["localDiscovery"] and not self.no_local,
                    body.get("interfaces", []),
                    body.get("localOptions", {}),
                )
            except Exception:
                self.profiles.save_settings(previous)
                raise
            self.updates.schedule_changed.set()
            self.fallback.configure(self.profiles.read()["settings"])
            self.messaging.outbox.configure(self.profiles.read()["settings"])
            self.messaging.announce_minutes = self.profiles.read()["settings"][
                "announceMinutes"
            ]
            return {
                "ok": True,
                "restartRequired": body.get("transportEnabled", False)
                != self.network.transport_enabled,
            }
        raise KeyError(path)

    def _post_messages(self, path, body):
        """Handle contact blocking, search, history and message submission."""
        if path in ("/api/messaging/draft/get", "/api/messaging/draft/save"):
            owner = self.profiles.get(body.get("owner"))["id"]
            if path.endswith("/save"):
                self.messaging.drafts.save(owner, body.get("key"), body.get("text"))
                return {"saved": True}
            return {"text": self.messaging.drafts.get(owner, body.get("key"))}
        if path in (
            "/api/messaging/preferences",
            "/api/messaging/read",
            "/api/messaging/info",
        ):
            owner = self.profiles.get(body.get("owner"))["id"]
            peer = body.get("peer")
            if path.endswith("/info"):
                return self.messaging.conversations.info(owner, peer)
            if path.endswith("/read"):
                preferences = self.messaging.preferences.read(
                    owner, peer, body.get("id")
                )
            else:
                preferences = self.messaging.preferences.update(owner, peer, body)
            return {"preferences": preferences}
        if path in ("/api/messaging/delete", "/api/messaging/delete-chat"):
            profile = self.profiles.get(body.get("owner"))
            if path.endswith("/delete") and not body.get("id"):
                raise ValueError("Choose a saved message to delete")
            return self.messaging.conversations.delete(
                profile["id"],
                body.get("peer"),
                body.get("id") if path.endswith("/delete") else None,
            )
        if path in (
            "/api/messaging/pin",
            "/api/messaging/forward",
            "/api/messaging/react",
        ):
            profile = self.profiles.get(body.get("owner"))
            if path.endswith("/pin"):
                return self.messaging.conversations.pin(
                    profile["id"], body.get("peer"), body.get("pinned")
                )
            self.messaging.activate(profile)
            if path.endswith("/react"):
                return self.messaging.conversations.react(
                    profile["id"], body.get("peer"), body.get("id"), body.get("content")
                )
            return self.messaging.conversations.forward(
                profile["id"], body.get("id"), body.get("peer")
            )
        if path == "/api/messaging/block":
            profile = self.profiles.get(body.get("owner"))
            return self.messaging.set_blocked(
                profile["id"], body.get("peer"), body.get("blocked")
            )
        if path == "/api/messaging/search":
            profile = self.profiles.get(body.get("owner"))
            if body.get("peer") is not None:
                matches = self.messaging.search(
                    profile["id"], body.get("query"), body["peer"]
                )
                return {"matches": matches[:500], "limited": len(matches) > 500}
            self.messaging.remember_peer_names(self.network.status()["announces"])
            return {"matches": self.messaging.search(profile["id"], body.get("query"))}
        messaging_routes = {
            "/api/messaging/activate",
            "/api/messaging/history",
            "/api/messaging/send",
        }
        if path in messaging_routes:
            profile = self.profiles.get(body.get("owner"))
            identity = self.messaging.activate(profile)
            if path.endswith("/activate"):
                if profile["id"] not in self.messaging.last_announced:
                    self.messaging.announce(profile["id"])
                return identity
            if path.endswith("/history"):
                # Saved names need periodic updates, not a full discovery sort on every poll.
                now = time.monotonic()
                if now - self.peer_names_refreshed >= 30:
                    self.messaging.remember_peer_names(
                        self.network.status()["announces"]
                    )
                    self.peer_names_refreshed = now
                return {
                    "messages": self.messaging.history(
                        profile["id"], around=body.get("around")
                    ),
                    "pinned": self.messaging.conversations.pins(profile["id"]),
                    "preferences": self.messaging.preferences.all(profile["id"]),
                    "blocked": self.messaging.blocked_contacts(profile["id"]),
                    "appearances": self.messaging.appearances(profile["id"]),
                    "propagation": {
                        "state": self.messaging.routers[profile["id"]][
                            0
                        ].propagation_transfer_state,
                        "progress": self.messaging.routers[profile["id"]][
                            0
                        ].propagation_transfer_progress,
                    },
                    "names": self.messaging.names(profile["id"]),
                }
            return self.messaging.send(
                profile["id"],
                body.get("peer"),
                body.get("content", ""),
                from_upload(body.get("attachments", [])),
                reply_to=body.get("reply_to"),
            )
        raise KeyError(path)

    def _post_pairing(self, path, body):
        """Create, connect and revoke paired clients."""
        if path.startswith("/api/pairing/"):
            if path == "/api/pairing/invite":
                if type(body.get("allowFirewall", False)) is not bool:
                    raise ValueError("Firewall choice must be true or false")
                result = self.pairing.invitation(body.get("host"), body.get("name"))
                if body.get("allowFirewall"):
                    from pairing_firewall import allow_listener

                    result["firewall"] = allow_listener(body["host"], result["port"])
                    (self.profiles.directory / "pairing-firewall-enabled").touch()
                return result
            if path == "/api/pairing/connect":
                return self.pairing.connect(
                    body.get("code"), body.get("owners"), body.get("name")
                )
            if path == "/api/pairing/revoke":
                return self.pairing.revoke(body.get("id"))
            if path == "/api/pairing/disconnect":
                self.pairing.disconnect()
                return {"ok": True}
            raise KeyError(path)

    def _post_radio(self, path, body):
        """List radios and control automatic LoRa mode."""
        if path == "/api/radio/automatic/start":
            return self.auto_lora.start(body.get("latitude"), body.get("longitude"))
        if path == "/api/radio/automatic/location":
            return self.auto_lora.update_location(
                body.get("latitude"), body.get("longitude")
            )
        if path == "/api/radio/automatic/stop":
            return self.auto_lora.stop()
        if path == "/api/radio/bluetooth":
            from rnode_config import bluetooth_devices

            return bluetooth_devices(scan=body.get("scan") is True)
        if path == "/api/radio/ports":
            from rnode_config import ports

            return ports()
        raise KeyError(path)

    def _post_stations(self, path, body):
        """Read and update the local station directory."""
        if path == "/api/stations/list":
            return self.network.stations.list(
                body.get("latitude"), body.get("longitude")
            )
        if path == "/api/stations/refresh":
            return self.network.stations.refresh()
        if path == "/api/stations/import":
            text = body.get("document")
            if not isinstance(text, str):
                raise ValueError("Choose a station JSON file")
            return self.network.stations.import_list(text.encode("utf-8"))
        if path == "/api/stations/from-download":
            # Native /file/ transfer uses existing bounded, owner-scoped jobs.
            name, data = self.browser.download(body.get("owner"), body.get("id"))
            return self.network.stations.import_list(data)
        raise KeyError(path)


class Handler(SimpleHTTPRequestHandler):
    @property
    def application(self):
        """Return the application instance attached to this HTTP server."""
        return self.server.application

    def __init__(self, *args, **kwargs):
        """Serve only files from the bundled UI directory."""
        server = args[2]
        super().__init__(*args, directory=str(server.application.ui_root), **kwargs)

    def setup(self):
        """Initialize the browser connection and its request timeout."""
        super().setup()
        # A stalled local request must not monopolize the single HTTP worker.
        self.connection.settimeout(10)

    def send_head(self):
        """Resolve a permitted UI asset before delegating file delivery."""
        if not self.valid_host():
            self.send_error(403, "Invalid host")
            return None
        root = Path(self.application.ui_root).resolve()
        target = Path(self.translate_path(self.path)).resolve()
        if not target.is_relative_to(root) or any(
            part.startswith(".") for part in target.relative_to(root).parts
        ):
            self.send_error(403, "File is outside the public UI")
            return None
        return super().send_head()

    def list_directory(self, path):
        """Refuse directory listings instead of exposing the server's files."""
        self.send_error(403, "Directory listing is disabled")
        return None

    def end_headers(self):
        """Attach the local client's security headers to every response."""
        # Only the bundled decoder worker may compile WebAssembly.
        script_policy = "'self'"
        if self.path.split("?", 1)[0] == "/codec2-worker.js":
            script_policy += " 'wasm-unsafe-eval'"
        self.send_header(
            "Content-Security-Policy",
            (
                f"default-src 'self'; script-src {script_policy}; style-src 'self'; "
                "img-src 'self' data: blob:; connect-src 'self'; frame-src http://*.localhost:*; "
                "media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
            ),
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        super().end_headers()

    def respond(self, result, status=200):
        """Write a JSON API response with explicit status and content length."""
        if isinstance(result, IdentityDownload):
            raw = result.data
            content_type = result.content_type
        else:
            raw = json.dumps(result).encode("utf-8")
            content_type = "application/json"
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(raw)))
        if isinstance(result, IdentityDownload):
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(result.filename, safe='')}",
            )
        self.end_headers()
        self.wfile.write(raw)

    def valid_host(self):
        """Require the expected loopback host and port before handling a request."""
        return self.headers.get_all("Host", []) == [self.application.host]

    def api_authorized(self):
        """Android shares loopback with other apps; its private key stays in app storage."""
        expected = self.application.access_key
        if expected is None:
            return True
        values = self.headers.get_all("Authorization", [])
        return len(values) == 1 and secrets.compare_digest(
            values[0].encode(), ("Bearer " + expected).encode()
        )

    def do_GET(self):
        """Serve an authorized read request or a permitted static UI asset."""
        if not self.valid_host():
            return self.respond({"error": "Invalid host"}, 403)
        if self.path.startswith("/api/"):
            if not self.api_authorized():
                return self.respond({"error": "Private client access required"}, 403)
            try:
                return self.respond(self.application.get(self.path))
            except KeyError:
                return self.respond({"error": "Not found"}, 404)
            except (ValueError, TypeError) as error:
                return self.respond({"error": str(error)}, 400)
        super().do_GET()

    def do_POST(self):
        # Origin checks and a token prevent unrelated pages from changing local state.
        """Check origin and mutation token before dispatching an API operation."""
        origins = self.headers.get_all("Origin", [])
        allowed_origin = not origins or origins == [self.application.origin]
        token = self.headers.get("X-Cixnet-Token", "")
        if (
            not self.valid_host()
            or not self.api_authorized()
            or not allowed_origin
            or not secrets.compare_digest(
                token.encode("utf-8"), self.application.token.encode("utf-8")
            )
        ):
            return self.respond({"error": "Request rejected"}, 403)
        try:
            lengths = self.headers.get_all("Content-Length", [])
            if self.headers.get_all("Transfer-Encoding") or len(lengths) != 1:
                self.close_connection = True
                raise ValueError(
                    "Use one Content-Length header without Transfer-Encoding"
                )
            length = int(lengths[0])
            limit = (
                2 * MAX_BYTES + 1024 * 1024
                if self.path in ("/api/history/import", "/api/backup/import")
                else 12 * 1024 * 1024
                if self.path == "/api/messaging/send"
                else 5 * 1024 * 1024
                if self.path == "/api/stations/import"
                else 65536
            )
            if not 1 <= length <= limit:
                raise ValueError("Invalid request size")
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError("Request body must be a JSON object")
            self.respond(self.application.post(self.path, body))
        except KeyError:
            self.respond({"error": "Not found"}, 404)
        except (ValueError, TypeError) as error:
            self.respond({"error": str(error)}, 400)
        except OSError:
            logging.exception("Local file operation failed")
            self.respond({"error": "A local file operation failed"}, 500)

    def log_message(self, format, *args):
        # Routine polling should not bury meaningful transport errors in logs.
        """Keep access logging under the handler's configured logging policy."""
        if len(args) > 1 and str(args[1]) not in ("200", "304"):
            super().log_message(format, *args)
