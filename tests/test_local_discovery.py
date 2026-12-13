import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local_discovery import LocalDiscovery, validate_schedule


class LocalDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.now = 0
        self.settings = {"localDiscovery": True}
        self.native = Mock()
        self.native.wifiNetwork.return_value = "wifi-1"
        self.network = SimpleNamespace(
            local_enabled=True, snapshot={"interfaces": []}, connection_activity=Mock()
        )
        profiles = Mock()
        profiles.read.side_effect = lambda: {"settings": self.settings}
        self.discovery = LocalDiscovery(
            profiles, self.network, self.native, lambda: self.now
        )
        self.gate = patch("android_network.set_discovery_active").start()
        self.addCleanup(patch.stopall)

    def tick(self, seconds):
        self.now = seconds
        self.discovery.tick()
        return self.native.discoveryMulticast.call_args.args[0]

    def test_window_retry_and_manual_scan(self):
        self.assertTrue(self.tick(0))
        self.assertFalse(self.tick(300))
        self.assertFalse(self.tick(3895))
        self.assertTrue(self.tick(3900))
        self.assertFalse(self.tick(4200))
        self.discovery.scan()
        self.assertTrue(self.tick(4201))

    def test_peers_keep_discovery_active_then_allow_a_grace_window(self):
        self.tick(0)
        self.network.snapshot["interfaces"] = [{"type": "AutoInterface", "peers": 1}]
        self.assertTrue(self.tick(400))
        self.network.snapshot["interfaces"] = []
        self.assertTrue(self.tick(405))
        self.assertFalse(self.tick(705))

    def test_wifi_change_disabled_and_always_on(self):
        self.tick(0)
        self.assertFalse(self.tick(300))
        self.native.wifiNetwork.return_value = "wifi-2"
        self.assertTrue(self.tick(305))
        self.settings["discoverySchedule"] = {"mode": "always"}
        self.assertTrue(self.tick(1000))
        self.settings["localDiscovery"] = False
        self.assertFalse(self.tick(1005))
        self.settings["localDiscovery"] = True
        self.native.wifiNetwork.return_value = ""
        self.assertFalse(self.tick(1010))
        self.assertEqual(self.network.connection_activity.call_count, 2)

    def test_invalid_settings(self):
        for value in (
            {"scanMinutes": True},
            {"retryMinutes": 0},
            {"mode": "other"},
            [],
        ):
            with self.assertRaises(ValueError):
                validate_schedule(value)
