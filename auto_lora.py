"""Location-ranked RNode tuning, advanced only by the receiver's main thread."""

import copy
import json
import threading
import time

import RNS

from rnode_config import validate_rnode
from stations import normalise

RADIO_FIELDS = ("frequency", "bandwidth", "sf", "cr")
DWELL_SECONDS = 60
RETRY_SECONDS = 300


def candidates(stations, radio):
    """Try distinct nearby profiles; never change band, power or access credentials."""
    result, seen = [], set()
    for station in stations:
        if station.get("distance_km", float("inf")) > 250:
            continue
        station = normalise(station)
        profile = tuple(station[key] for key in RADIO_FIELDS)
        if profile in seen:
            continue
        try:
            validate_rnode({**radio, **dict(zip(RADIO_FIELDS, profile))})
        except ValueError:
            continue
        seen.add(profile)
        result.append(station)
        if len(result) == 12:
            break
    return result


class AutomaticLoRa:
    aspect_filter = None
    receive_path_responses = True

    def __init__(self, profiles, network, no_local=False):
        self.profiles, self.network = profiles, network
        self.no_local = no_local
        self.path = profiles.directory / "automatic-lora.json"
        self.lock = threading.RLock()
        self.mode = None
        self.phase, self.error = "off", ""
        self.index = -1
        self.deadline = 0
        self.heard = None
        self.listen_since = 0
        self.current = None
        try:
            if self.path.stat().st_size > 65536:
                raise ValueError("Automatic LoRa state is too large")
            mode = json.loads(self.path.read_text("utf-8"))
            validate_rnode(mode["original"])
            if not 1 <= len(mode["candidates"]) <= 12:
                raise ValueError("Invalid saved radio candidates")
            mode["candidates"] = [normalise(s) for s in mode["candidates"]]
            for station in mode["candidates"]:
                validate_rnode(
                    {**mode["original"], **{k: station[k] for k in RADIO_FIELDS}}
                )
            self.mode = mode
            self.phase = "starting"
        except FileNotFoundError:
            pass
        except (OSError, ValueError, KeyError, TypeError) as error:
            self.phase, self.error = "error", str(error)
        RNS.Transport.register_announce_handler(self)

    def status(self):
        with self.lock:
            radio = (
                self.network.radio_interface(self.mode["original"]["name"])
                if self.mode
                else None
            )
            return dict(
                enabled=self.mode is not None,
                phase=self.phase,
                online=bool(radio and radio.online),
                error=self.error,
                interface=self.mode["original"]["name"] if self.mode else None,
                candidate=self.current,
                heard=self.heard,
                attempt=max(0, self.index + 1),
                total=len(self.mode["candidates"]) if self.mode else 0,
            )

    def start(self, latitude, longitude):
        android = RNS.vendor.platformutils.is_android()
        if self.network.phase != "running":
            raise ValueError("Start the Reticulum core first")
        settings = self.profiles.read()["settings"]
        from rnode_config import ports

        attached = {port["port"] for port in ports()["ports"]}
        radios = [
            r
            for r in settings["interfaces"]
            if r.get("type") == "RNodeInterface"
            and (
                (android and r.get("transport") in ("ble", "classic"))
                or (not android and r.get("serialPort") in attached)
            )
        ]
        if not radios:
            raise ValueError(
                "Add a Bluetooth RNode in Settings first"
                if android
                else "Connect a configured USB RNode first"
            )
        radio = copy.deepcopy(next((r for r in radios if r.get("enabled")), radios[0]))
        if self.mode and radio["serialPort"] == self.mode["original"]["serialPort"]:
            radio = copy.deepcopy(self.mode["original"])
        validate_rnode(radio)
        rows = self.network.stations.list(latitude, longitude)["stations"]
        choices = candidates(rows, radio)
        if not choices:
            raise ValueError(
                "No compatible station profiles within 250 km. Update the station list first."
            )
        if self.mode:
            self.stop()
        mode = dict(original=radio, candidates=choices)
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(mode), "utf-8")
        temporary.replace(self.path)
        with self.lock:
            self.mode, self.index = mode, -1
            self.current, self.heard = None, None
            self.phase, self.error, self.deadline = "starting", "", 0
        return self.status()

    def _apply(self, station=None, restore=False, listening=False):
        settings = self.profiles.read()["settings"]
        original = self.mode["original"]
        radios = copy.deepcopy(settings["interfaces"])
        index = next(
            (
                i
                for i, r in enumerate(radios)
                if r.get("type") == "RNodeInterface"
                and r.get("serialPort") == original["serialPort"]
            ),
            None,
        )
        if index is None:
            raise ValueError("The automatic radio was removed from Settings")
        radio = copy.deepcopy(original)
        if not restore:
            radio.update({k: station[k] for k in RADIO_FIELDS})
            radio["enabled"] = True
            # Scanning never broadcasts on each candidate frequency.
            if listening:
                radio["receiveOnly"] = True
        radios[index] = radio
        if restore:
            self.profiles.save_settings({**settings, "interfaces": radios})
        self.network.apply_interfaces(
            settings["localDiscovery"] and not self.no_local,
            radios,
            settings.get("localOptions", {}),
        )
        if not restore:
            live = self.network.radio_interface(original["name"])
            if live is None or not live.online or not getattr(live, "validcfg", False):
                raise ValueError("The RNode did not confirm its radio configuration")
        if not restore and not listening:
            self.profiles.save_settings({**settings, "interfaces": radios})

    def stop(self, restore=True):
        with self.lock:
            error = ""
            try:
                if self.mode and restore:
                    self._apply(restore=True)
            except Exception as failure:
                error = "Original settings saved; radio restore failed: " + str(failure)
            self.path.unlink(missing_ok=True)
            self.mode, self.current, self.heard = None, None, None
            self.phase, self.error = "off", error
        return self.status()

    def close(self):
        RNS.Transport.deregister_announce_handler(self)

    def tick(self):
        with self.lock:
            self._tick()

    def _tick(self):
        if not self.mode or self.phase in ("error", "heard"):
            return
        try:
            if self.heard and self.phase in ("trying", "waiting"):
                self.phase = "heard"
                self._apply(self.current)
                return
            if time.monotonic() < self.deadline:
                return
            if self.network.radio_busy(self.mode["original"]["name"]):
                self.deadline = time.monotonic() + 30
                return
            if self.phase == "waiting":
                self.index = -1
            self.index += 1
            if self.index >= len(self.mode["candidates"]):
                self.index = 0
                self.phase = "waiting"
            else:
                self.phase = "trying"
            self.current = self.mode["candidates"][self.index]
            self.heard = None
            phase = self.phase
            self.phase = "tuning"
            self._apply(self.current, listening=phase == "trying")
            self.listen_since = time.time()
            self.phase = phase
            self.deadline = time.monotonic() + (
                RETRY_SECONDS if self.phase == "waiting" else DWELL_SECONDS
            )
        except Exception as error:
            # Preserve the original configuration even if a USB device disappears.
            self.phase, self.error = "error", str(error)
            try:
                self._apply(restore=True)
            except Exception as restore_error:
                self.error += "; restore: " + str(restore_error)

    def received_announce(
        self, destination_hash, announced_identity, app_data, announce_packet_hash
    ):
        with self.lock:
            self._heard(destination_hash, announced_identity, announce_packet_hash)

    def _heard(self, destination_hash, announced_identity, announce_packet_hash):
        if not self.mode or self.phase not in ("trying", "waiting", "heard"):
            return
        packet = RNS.Transport.get_cached_packet(
            announce_packet_hash, packet_type="announce"
        )
        radio = self.network.radio_interface(self.mode["original"]["name"])
        if packet is None or radio is None or packet.receiving_interface is not radio:
            return
        with RNS.Transport.path_table_lock:
            route = RNS.Transport.path_table.get(destination_hash)
            if not route or route[0] < self.listen_since:
                return
        with self.lock:
            self.heard = dict(
                address=destination_hash.hex(),
                identity=announced_identity.hash.hex(),
                name=self.network.announces.get(destination_hash.hex(), {}).get(
                    "display_name"
                )
                or destination_hash.hex()[:12],
                received=time.time(),
            )
