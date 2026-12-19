"""Reticulum connections, routing and service discovery."""

import logging
import threading
import time
from pathlib import Path

import LXMF
import RNS

from interface_config import definitions, write_config

MAX_DISCOVERED_DESTINATIONS = 10_000
OTHER_ANNOUNCE_RETENTION = 5 * 60
DISCOVERY_IDLE_SECONDS = 20 * 60
CONNECTION_DISCOVERY_SECONDS = 10 * 60
CONNECTION_DISCOVERY_COOLDOWN = 30 * 60


ANNOUNCE_KINDS = {
    "lxmf.delivery": "lxmf",
    "nomadnetwork.node": "node",
    "nomadpl.node": "nomadpl",
    "retdns.server": "dns",
    "rrc.hub": "group",
    "lxmf.propagation": "relay",
    "rnstransport.discovery.interface": "transport",
}


def _announce_kind(destination_hash, identity):
    for aspect, kind in ANNOUNCE_KINDS.items():
        if (
            RNS.Destination.hash_from_name_and_identity(aspect, identity)
            == destination_hash
        ):
            return kind
    return "unknown"


def _dns_info(app_data):
    import RNS.vendor.umsgpack as msgpack

    if not isinstance(app_data, bytes) or len(app_data) > 256:
        return None
    try:
        info = msgpack.unpackb(app_data)
    except Exception:
        return None
    if (
        not isinstance(info, dict)
        or type(info.get("version")) is not int
        or info["version"] != 1
    ):
        return None
    name = info.get("name")
    if (
        not isinstance(name, str)
        or not 1 <= len(name.encode("utf-8")) <= 128
        or any(ord(char) < 32 for char in name)
    ):
        return None
    return {"version": 1, "name": name}


class MessagingAnnounces:
    """Keep delivery retries and drive-by mailbox checks independent of discovery."""

    receive_path_responses = False

    def __init__(self, network, aspect):
        self.network = network
        self.aspect_filter = aspect

    def received_announce(self, destination_hash, announced_identity, app_data):
        callback = getattr(self.network, "on_destination", None)
        if callback:
            callback(destination_hash.hex())


def readable_announce(data):
    """Never interpret binary metadata as lossy UTF-8 display text."""
    if not data:
        return ""
    try:
        text = data[:4096].decode("utf-8")
        if any(ord(char) < 32 and char not in "\n\r\t" for char in text):
            raise ValueError("Binary controls")
        return text
    except (UnicodeError, ValueError):
        import json

        import RNS.vendor.umsgpack as msgpack

        try:
            decoded = msgpack.unpackb(data[:4096])
            if not isinstance(decoded, (dict, list, tuple)):
                raise ValueError("Unstructured binary data")
            return json.dumps(
                decoded,
                ensure_ascii=True,
                default=lambda value: (
                    value.hex() if isinstance(value, bytes) else str(value)
                ),
            )[:4096]
        except Exception:
            return f"Binary announce ({len(data)} bytes): " + data[:64].hex()


class Network:
    """Own an isolated Reticulum core and publish bounded observation snapshots."""

    def __init__(self, data, test_listen=None, test_connect=None):
        """Initialize managed interfaces and bounded network-discovery state."""
        self.data = Path(data)
        self._stations = None
        self.stats_requested = 0
        self.stats_wake = threading.Event()
        self.core = None
        self.phase = "not_started"
        self.error = None
        from discovery_store import DiscoveryStore

        self.discovery = DiscoveryStore(self.data)
        self.announces = self.discovery.load()
        from discovery_updates import DiscoveryUpdates

        self.discovery_updates = DiscoveryUpdates()
        self.lock = threading.RLock()
        self.last_user_activity = time.monotonic()
        self.connection_discovery_until = 0
        self.last_connection_discovery = float("-inf")
        self.connected_radios = set()
        self.discovery_listening = False
        self.local_enabled = False
        self.started = None
        self.snapshot = {"interfaces": [], "peers": 0, "rx": 0, "tx": 0}
        self.test_listen, self.test_connect = test_listen, test_connect
        self.managed = {}
        self.transport_enabled = False
        self.config_path = self.data / "network" / "config"

    @property
    def stations(self):
        """Open storage only when learning or browsing stations is requested."""
        from stations import Stations

        with self.lock:
            if self._stations is None:
                self._stations = Stations(self.data)
            return self._stations

    def start(self, local=True, interfaces=None, local_options=None):
        """Validate interfaces before entering the startup state."""
        with self.lock:
            if self.phase in ("starting", "running"):
                return
            if self.phase == "error":
                raise ValueError("Restart ciXnet before retrying network startup")
            self.managed = definitions(local, interfaces or [], local_options)
            self.local_enabled = local
            self.phase = "starting"
            self._start()

    def _start(self):
        # This private configuration never overwrites ~/.reticulum/config.
        """Create the Reticulum instance and attach its configured interfaces."""
        try:
            configdir = self.data / "network"
            configdir.mkdir(exist_ok=True)
            write_config(
                self.config_path,
                self.managed,
                self.test_listen,
                self.test_connect,
                self.transport_enabled,
            )
            self.core = RNS.Reticulum(
                configdir=str(configdir), loglevel=3, enable_stamping=True
            )
            RNS.Transport.register_announce_handler(self)
            # Use upstream validation, including discovery stamps and encryption.
            # Learning never enables automatic connections or publishes location.
            from RNS.Discovery import InterfaceAnnounceHandler

            self.station_handler = InterfaceAnnounceHandler(
                callback=self.stations.learn
            )
            RNS.Transport.register_announce_handler(self.station_handler)
            self.discovery_listening = True
            self.messaging_handlers = [
                MessagingAnnounces(self, aspect)
                for aspect in ("lxmf.delivery", "lxmf.propagation")
            ]
            for handler in self.messaging_handlers:
                RNS.Transport.register_announce_handler(handler)
            with self.lock:
                self.phase = "running"
                self.started = time.time()
            threading.Thread(target=self._observe, daemon=True).start()
        except Exception as error:
            with self.lock:
                self.error = str(error)
                self.phase = "error"

    def apply_interfaces(self, local, interfaces, local_options=None):
        """Reconcile only our managed interfaces; preserve test links and routers.

        This executes on the main HTTP thread, using Reticulum's supported
        attach/detach API. Unreachable TCP peers reconnect in Reticulum itself.
        """
        wanted = definitions(local, interfaces, local_options)
        previous = self.managed
        removed = [name for name in previous if previous[name] != wanted.get(name)]
        added = [name for name in wanted if wanted[name] != previous.get(name)]
        write_config(
            self.config_path,
            wanted,
            self.test_listen,
            self.test_connect,
            self.transport_enabled,
        )
        detached, attached = [], []
        try:
            for name in removed:
                if not self.core.detach_interface(name):
                    raise ValueError(f"Could not disable interface {name}")
                detached.append(name)
            for name in added:
                if not self.core.attach_interface(name):
                    raise ValueError(f"Could not enable interface {name}")
                attached.append(name)
        except Exception:
            write_config(
                self.config_path,
                previous,
                self.test_listen,
                self.test_connect,
                self.transport_enabled,
            )
            for name in attached:
                self.core.detach_interface(name)
            for name in detached:
                self.core.attach_interface(name)
            raise
        self.managed = wanted
        self.local_enabled = local

    def radio_interface(self, name):
        """Resolve only an attached RNode, never a similarly named TCP interface."""
        if RNS.vendor.platformutils.is_android():
            from RNS.Interfaces.Android.RNodeInterface import RNodeInterface
        else:
            from RNS.Interfaces.RNodeInterface import RNodeInterface

        return next(
            (
                interface
                for interface in RNS.Transport.interfaces
                if isinstance(interface, RNodeInterface)
                and interface.name == "ciXnet " + name
            ),
            None,
        )

    def radio_busy(self, name):
        """Do not change channels underneath a live link or queued transmission."""
        radio = self.radio_interface(name)
        if radio is None:
            return False
        return bool(
            getattr(radio, "packet_queue", [])
            or any(
                getattr(link, "attached_interface", None) is radio
                for link in RNS.Transport.active_links + RNS.Transport.pending_links
            )
        )

    def _observe(self):
        failed = False
        while True:
            try:
                self.update_discovery_activity()
                self._expire_other_announces()
                self._refresh_stats()
                failed = False
            except Exception:
                # A radio may disappear while Reticulum is reading its counters.
                if not failed:
                    logging.getLogger(__name__).warning(
                        "Network observation failed. Retrying.", exc_info=True
                    )
                failed = True
            recent = time.monotonic() - self.stats_requested < 15
            self.stats_wake.wait(2 if recent else 30)
            self.stats_wake.clear()

    def _refresh_stats(self):
        stats = self.core.get_interface_stats() or {}
        interfaces = []
        for item in stats.get("interfaces", []):
            interfaces.append(
                {
                    "name": str(item.get("name", "Interface")),
                    "type": str(item.get("type", "")),
                    "online": bool(item.get("status")),
                    # An online TCP client has exactly one remote endpoint.
                    "peers": (
                        int(bool(item.get("status")))
                        if item.get("type")
                        in ("TCPClientInterface", "ConnectedTCPInterface")
                        else item.get("peers") or 0
                    ),
                    "rx": item.get("rxb", 0),
                    "tx": item.get("txb", 0),
                    "radio": {
                        key: item.get(key)
                        for key in (
                            "frequency",
                            "bandwidth",
                            "sf",
                            "cr",
                            "txpower",
                            "rssi",
                            "snr",
                        )
                    }
                    if item.get("type") == "RNodeInterface"
                    else None,
                }
            )
        with self.lock:
            self.snapshot = {
                "interfaces": interfaces,
                "peers": sum(i["peers"] for i in interfaces),
                "rx": stats.get("rxb", 0),
                "tx": stats.get("txb", 0),
            }
        self.observe_radio_connections(interfaces)

    aspect_filter = None
    receive_path_responses = False

    def user_activity(self):
        """Resume discovery when someone returns to or interacts with the client."""
        with self.lock:
            self.last_user_activity = time.monotonic()
            self.update_discovery_activity()
        self.stats_wake.set()

    def connection_activity(self):
        """Listen briefly on arrival; reconnect flapping cannot extend the window."""
        with self.lock:
            now = time.monotonic()
            if now - self.last_connection_discovery < CONNECTION_DISCOVERY_COOLDOWN:
                return
            self.last_connection_discovery = now
            self.connection_discovery_until = now + CONNECTION_DISCOVERY_SECONDS
            self.update_discovery_activity()
        self.stats_wake.set()

    def observe_radio_connections(self, interfaces):
        radios = {
            (
                item["name"],
                tuple(
                    (item.get("radio") or {}).get(key)
                    for key in ("frequency", "bandwidth", "sf", "cr")
                ),
            )
            for item in interfaces
            if item["type"] == "RNodeInterface" and item["online"]
        }
        if radios - self.connected_radios:
            self.connection_activity()
        self.connected_radios = radios

    def discovery_active(self):
        now = time.monotonic()
        return (
            now - self.last_user_activity < DISCOVERY_IDLE_SECONDS
            or now < self.connection_discovery_until
        )

    def update_discovery_activity(self):
        """Detach discovery callbacks while idle, avoiding per-announce threads."""
        with self.lock:
            if self.core is None or not hasattr(self, "station_handler"):
                return
            listening = self.discovery_active()
            if listening == self.discovery_listening:
                return
            operation = (
                RNS.Transport.register_announce_handler
                if listening
                else RNS.Transport.deregister_announce_handler
            )
            for handler in (self, self.station_handler):
                operation(handler)
            self.discovery_listening = listening

    def received_announce(self, destination_hash, announced_identity, app_data):
        """Refresh discovery order when a destination announces again."""
        with self.lock:
            if hasattr(self, "last_user_activity") and not self.discovery_active():
                return
            address = destination_hash.hex()
            kind = _announce_kind(destination_hash, announced_identity)
            name = dns_info = None
            if kind == "lxmf":
                name = LXMF.display_name_from_app_data(app_data)
            elif kind in ("node", "nomadpl"):
                name = (app_data or b"")[:256].decode("utf-8", errors="replace")
            elif kind == "group":
                from rrc_protocol import hub_name

                name = hub_name(app_data) or "RRC hub"
            elif kind == "dns":
                dns_info = _dns_info(app_data)
                if dns_info is None:
                    return
                name = dns_info["name"]
            elif kind == "relay":
                name = "LXMF relay"
            self.announces.pop(address, None)
            self.announces[address] = {
                "address": address,
                "identity": announced_identity.hash.hex(),
                "received": time.time(),
                "display_name": name,
                "kind": kind,
                "data": readable_announce(app_data),
                "dns": dns_info,
            }
            if hasattr(self, "discovery_updates"):
                self.discovery_updates.changed(address)
            store = getattr(self, "discovery", None)
            if store:
                try:
                    store.remember(self.announces[address])
                except Exception as error:
                    RNS.log(
                        "Could not save discovery entry: " + str(error), RNS.LOG_ERROR
                    )
            if len(self.announces) > MAX_DISCOVERED_DESTINATIONS:
                removed = next(iter(self.announces))
                del self.announces[removed]
                if hasattr(self, "discovery_updates"):
                    self.discovery_updates.changed(removed)

    def _expire_other_announces(self):
        """Expire unknown services after five minutes and other entries after 48 hours."""
        from discovery_store import RETENTION_SECONDS

        now = time.time()
        with self.lock:
            expired = [
                address
                for address, entry in self.announces.items()
                if entry["received"]
                < now
                - (
                    OTHER_ANNOUNCE_RETENTION
                    if entry["kind"] == "unknown"
                    else RETENTION_SECONDS
                )
            ]
            for address in expired:
                del self.announces[address]
                if hasattr(self, "discovery_updates"):
                    self.discovery_updates.changed(address)

    def changes(self, cursor=None):
        self._expire_other_announces()
        with self.lock:
            return self.discovery_updates.snapshot(self.announces, cursor)

    def status(self, include_announces=True):
        """Build the client-visible snapshot of connectivity, peers and announces."""
        self._expire_other_announces()
        now = time.monotonic()
        if now - self.stats_requested > 10:
            self.stats_wake.set()
        self.stats_requested = now
        with self.lock:
            return {
                "phase": self.phase,
                "error": self.error,
                "localEnabled": self.local_enabled,
                "started": self.started,
                "discoverySleeping": not self.discovery_listening,
                "gateway": self.fallback.snapshot()
                if hasattr(self, "fallback")
                else None,
                **self.snapshot,
                **(
                    {
                        "announces": sorted(
                            self.announces.values(),
                            key=lambda a: a["received"],
                            reverse=True,
                        )
                    }
                    if include_announces
                    else {}
                ),
            }
