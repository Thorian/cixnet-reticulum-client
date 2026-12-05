"""Automatic profile choice, verified radio reception and restoration."""

import copy
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import RNS

from auto_lora import AutomaticLoRa, candidates
from profiles import ProfileStore

RADIO = dict(
    name="USB radio",
    type="RNodeInterface",
    enabled=False,
    serialPort="COM3",
    band="900",
    frequency=915000000,
    bandwidth=500000,
    sf=10,
    cr=5,
    txpower=0,
    receiveOnly=False,
)


def station(name="Nearby", **changes):
    return dict(
        identity="a" * 32,
        name=name,
        latitude=44,
        longitude=-66,
        frequency=914875000,
        bandwidth=125000,
        sf=8,
        cr=5,
        first_seen=1,
        last_seen=time.time(),
        distance_km=1,
        **changes,
    )


class AutomaticTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.profiles = ProfileStore(self.temp.name)
        settings = self.profiles.read()["settings"]
        self.profiles.save_settings({**settings, "interfaces": [copy.deepcopy(RADIO)]})
        self.radio = SimpleNamespace(online=True, validcfg=True)
        self.applied = []
        self.network = SimpleNamespace(
            phase="running",
            announces={},
            stations=SimpleNamespace(list=lambda lat, lon: {"stations": [station()]}),
            apply_interfaces=lambda local, radios, options: self.applied.append(radios),
            radio_interface=lambda name: self.radio,
            radio_busy=lambda name: False,
        )
        self.mode = AutomaticLoRa(self.profiles, self.network)
        self.ports = patch(
            "rnode_config.ports", return_value={"ports": [{"port": "COM3"}]}
        )
        self.ports.start()

    def tearDown(self):
        self.ports.stop()
        RNS.Transport.deregister_announce_handler(self.mode)
        self.temp.cleanup()

    def test_candidates_deduplicate_profiles_and_stay_in_hardware_band(self):
        wrong = {**station(), "frequency": 433000000}
        far = {**station(), "distance_km": 500}
        result = candidates([station(), station("Same profile"), wrong, far], RADIO)
        self.assertEqual([s["name"] for s in result], ["Nearby"])

    def test_android_uses_a_saved_bluetooth_radio_without_usb_enumeration(self):
        settings = self.profiles.read()["settings"]
        radio = {**RADIO, "transport": "ble", "serialPort": "AA:BB:CC:DD:EE:FF"}
        self.profiles.save_settings({**settings, "interfaces": [radio]})
        with patch("RNS.vendor.platformutils.is_android", return_value=True):
            self.mode.start(44, -66)
            self.mode.tick()
        self.assertEqual(self.applied[-1][0]["transport"], "ble")
        self.assertTrue(self.applied[-1][0]["receiveOnly"])
        self.mode.stop()
        self.assertEqual(self.applied[-1][0], radio)

    def test_start_tunes_without_a_second_save_and_stop_restores_original(self):
        self.mode.start(44, -66)
        self.mode.tick()
        tuned = self.applied[-1][0]
        self.assertTrue(tuned["enabled"])
        self.assertTrue(tuned["receiveOnly"])
        self.assertEqual(tuned["frequency"], 914875000)
        self.assertEqual(tuned["txpower"], RADIO["txpower"])
        self.mode.stop()
        self.assertEqual(self.applied[-1][0], RADIO)
        self.assertFalse(self.mode.path.exists())

    def test_restarting_mode_keeps_the_original_restore_point(self):
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.deadline = 0
        self.mode.tick()
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.stop()
        self.assertEqual(self.applied[-1][0], RADIO)

    def test_unconfirmed_scan_uses_best_profile_without_claiming_reception(self):
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.deadline = 0
        self.mode.tick()
        self.assertEqual(self.mode.phase, "waiting")
        self.assertIsNone(self.mode.status()["heard"])
        self.assertFalse(self.applied[-1][0]["receiveOnly"])
        self.assertEqual(
            self.profiles.read()["settings"]["interfaces"][0]["frequency"], 914875000
        )

    def test_only_fresh_validated_announces_on_selected_radio_stop_scanning(self):
        self.mode.start(44, -66)
        self.mode.tick()
        destination = b"b" * 16
        identity = SimpleNamespace(hash=b"c" * 16)
        packet = SimpleNamespace(receiving_interface=object())
        with (
            patch.object(RNS.Transport, "get_cached_packet", return_value=packet),
            patch.object(RNS.Transport, "path_table", {destination: [time.time()]}),
        ):
            self.mode.received_announce(destination, identity, b"", b"d" * 32)
            self.assertIsNone(self.mode.heard)
            packet.receiving_interface = self.radio
            self.mode.received_announce(destination, identity, b"", b"d" * 32)
            self.assertEqual(self.mode.heard["address"], destination.hex())
        self.mode.tick()
        self.assertEqual(self.mode.phase, "heard")
        self.assertFalse(self.applied[-1][0]["receiveOnly"])

    def test_old_announce_and_active_links_do_not_trigger_retuning(self):
        self.mode.start(44, -66)
        self.mode.tick()
        destination = b"b" * 16
        packet = SimpleNamespace(receiving_interface=self.radio)
        with (
            patch.object(RNS.Transport, "get_cached_packet", return_value=packet),
            patch.object(RNS.Transport, "path_table", {destination: [1]}),
        ):
            self.mode.received_announce(
                destination, SimpleNamespace(hash=b"c" * 16), b"", b"d" * 32
            )
        self.assertIsNone(self.mode.heard)
        count = len(self.applied)
        self.network.radio_busy = lambda name: True
        self.mode.deadline = 0
        self.mode.tick()
        self.assertEqual(len(self.applied), count)

    def test_failed_tune_restores_original_and_reports_error(self):
        self.mode.start(44, -66)
        original_apply = self.network.apply_interfaces

        def apply(local, radios, options):
            if radios[0]["enabled"]:
                raise OSError("USB unplugged")
            original_apply(local, radios, options)

        self.network.apply_interfaces = apply
        self.mode.tick()
        self.assertEqual(self.mode.phase, "error")
        self.assertIn("USB unplugged", self.mode.error)
        self.assertEqual(self.applied[-1][0], RADIO)

    def test_mode_resumes_after_restart_without_saving_device_position(self):
        self.mode.start(44, -66)
        saved = self.mode.path.read_text()
        self.assertNotIn('"position"', saved)
        resumed = AutomaticLoRa(self.profiles, self.network)
        try:
            self.assertEqual(resumed.phase, "starting")
            resumed.tick()
            self.assertEqual(resumed.phase, "trying")
        finally:
            RNS.Transport.deregister_announce_handler(resumed)

    def test_location_refresh_runs_once_a_minute_without_reapplying_same_profile(self):
        fixes = []
        self.mode.location_provider = SimpleNamespace(
            start=lambda: None,
            stop=lambda: None,
            sample=lambda: fixes.append(True) or {"latitude": 44, "longitude": -66},
        )
        with patch("auto_lora.time.monotonic", return_value=100):
            self.mode.start(44, -66)
            self.mode.tick()
        count = len(self.applied)
        with patch("auto_lora.time.monotonic", return_value=159):
            self.mode.tick()
        self.assertFalse(fixes)
        self.mode.phase = "heard"
        with patch("auto_lora.time.monotonic", return_value=160):
            self.mode.tick()
            self.mode.tick()
        self.assertEqual(len(fixes), 1)
        self.assertEqual(len(self.applied), count)

    def test_roaming_defers_a_changed_profile_until_transfer_finishes(self):
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.phase = "heard"
        changed = {**station("Next town"), "frequency": 915000000}
        self.network.stations.list = lambda lat, lon: {"stations": [changed]}
        self.mode.update_location(45, -65)
        count = len(self.applied)
        self.network.radio_busy = lambda name: True
        self.mode.tick()
        self.assertEqual(len(self.applied), count)
        self.network.radio_busy = lambda name: False
        self.mode.tick()
        self.assertEqual(self.applied[-1][0]["frequency"], 915000000)
        self.assertTrue(self.applied[-1][0]["receiveOnly"])
        self.assertEqual(self.mode.phase, "trying")

    def test_initial_connection_and_reconnection_reannounce_with_cooldown(self):
        announces = []
        self.mode.on_connected = announces.append
        self.mode.start(44, -66)
        self.mode.tick()
        self.assertFalse(announces)  # Listening candidates never announce.
        self.mode.phase = "waiting"
        self.mode.deadline = float("inf")
        with patch("auto_lora.time.monotonic", return_value=100):
            self.mode.tick()
            self.mode.tick()
            self.radio.online = False
            self.mode.tick()
            self.radio.online = True
            self.mode.tick()
        self.assertEqual(announces, [self.radio])
        with patch("auto_lora.time.monotonic", return_value=160):
            self.mode.tick()
        self.assertEqual(announces, [self.radio, self.radio])

    def test_failed_location_fix_keeps_current_radio_and_receiving(self):
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.phase = "heard"

        def unavailable():
            raise ValueError("Location unavailable")

        self.mode.location_provider = SimpleNamespace(sample=unavailable)
        self.mode.next_location = 0
        count = len(self.applied)
        self.mode.tick()
        self.assertEqual(len(self.applied), count)
        self.assertEqual(self.mode.phase, "heard")
        self.assertEqual(self.mode.status()["locationError"], "Location unavailable")

    def test_failed_reannounce_does_not_retry_on_every_receiver_tick(self):
        calls = []

        def fail(radio):
            calls.append(radio)
            raise OSError("Radio disconnected")

        self.mode.on_connected = fail
        self.mode.start(44, -66)
        self.mode.tick()
        self.mode.phase = "waiting"
        self.mode.deadline = float("inf")
        with patch("auto_lora.time.monotonic", return_value=100):
            self.mode.tick()
            self.mode.tick()
        self.assertEqual(len(calls), 1)
