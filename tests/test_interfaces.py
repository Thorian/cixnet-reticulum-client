"""Safe interface definitions and rollback of failed live updates."""

import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_core  # noqa: F401 - configures supplied dependency sources.
from RNS.vendor.configobj import ConfigObj

from interface_config import definitions, validate_interfaces, write_config
from network import Network


class InterfaceTests(unittest.TestCase):
    def test_lightweight_status_does_not_copy_the_discovery_list(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.announces["a" * 32] = {"received": time.time(), "kind": "node"}
            self.assertNotIn("announces", network.status(include_announces=False))
            self.assertEqual(len(network.status()["announces"]), 1)

    def test_config_quotes_values_and_keeps_lan_and_tcp_separate(self):
        """Generate safe interface configuration with distinct LAN and TCP entries."""
        item = {
            "name": "Gateway",
            "type": "TCPClientInterface",
            "host": "::1",
            "port": 4242,
            "enabled": True,
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config"
            write_config(path, definitions(True, [item]), test_listen=4243)
            parsed = ConfigObj(str(path))
            self.assertEqual(
                parsed["interfaces"]["ciXnet Gateway"]["target_host"], "::1"
            )
            self.assertEqual(
                parsed["interfaces"]["Local network"]["type"], "AutoInterface"
            )
            self.assertEqual(
                parsed["interfaces"]["Local test listener"]["listen_ip"], "127.0.0.1"
            )
        self.assertEqual(definitions(False, [{**item, "enabled": False}]), {})

    def test_rejects_injection_duplicate_names_and_invalid_ports(self):
        """Reject unsafe interface text, duplicate entries and invalid port values."""
        item = {
            "name": "Gateway",
            "type": "TCPClientInterface",
            "host": "localhost",
            "port": 4242,
            "enabled": True,
        }
        for changed in (
            {"name": "[bad]"},
            {"host": "a\nb"},
            {"host": "http://example.com"},
            {"port": True},
            {"port": 65536},
            {"enabled": "true"},
        ):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                validate_interfaces([{**item, **changed}])
        with self.assertRaises(ValueError):
            validate_interfaces([item, {**item, "name": "gateway"}])

    def test_listener_backbone_and_advanced_options(self):
        links = [
            dict(
                name="LAN TCP",
                type="TCPServerInterface",
                host="0.0.0.0",
                port=4242,
                enabled=True,
                options={"mode": "access_point", "bitrate": 10000000},
            ),
            dict(
                name="Backbone",
                type="BackboneInterface",
                host="example.org",
                port=7822,
                enabled=True,
                options={},
            ),
            dict(
                name="UDP",
                type="UDPInterface",
                enabled=True,
                options={"listen_ip": "0.0.0.0", "listen_port": 4243},
            ),
        ]
        result = definitions(True, links, {"devices": ["Wi-Fi"], "group_id": "test"})
        self.assertEqual(result["ciXnet LAN TCP"]["listen_port"], 4242)
        self.assertEqual(result["ciXnet Backbone"]["remote"], "example.org")
        self.assertEqual(result["ciXnet UDP"]["listen_port"], 4243)
        self.assertEqual(result["Local network"]["devices"], ["Wi-Fi"])
        for options in (
            {"type": "CustomInterface"},
            {"enabled": True},
            {"bad\nkey": "value"},
            {"nested": {}},
            {"value": float("nan")},
        ):
            with self.subTest(options=options), self.assertRaises(ValueError):
                definitions(False, [{**links[0], "options": options}])

    def test_live_update_attaches_then_removes_listener(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(Path(directory))
            network.config_path.parent.mkdir()
            network.core = Mock()
            link = dict(
                name="LAN TCP",
                type="TCPServerInterface",
                host="127.0.0.1",
                port=4242,
                enabled=True,
            )
            network.apply_interfaces(False, [link])
            network.core.attach_interface.assert_called_once_with("ciXnet LAN TCP")
            network.apply_interfaces(False, [])
            network.core.detach_interface.assert_called_once_with("ciXnet LAN TCP")
            self.assertEqual(network.managed, {})

    def test_failed_attach_restores_previous_configuration(self):
        """Roll back managed interface changes when attachment fails."""
        with tempfile.TemporaryDirectory() as directory:
            network = Network(Path(directory))
            network.config_path.parent.mkdir()
            network.managed = {}
            network.core = Mock()
            network.core.attach_interface.return_value = False
            write_config(network.config_path, {})
            item = {
                "name": "Gateway",
                "type": "TCPClientInterface",
                "host": "localhost",
                "port": 4242,
                "enabled": True,
            }
            with self.assertRaises(ValueError):
                network.apply_interfaces(False, [item])
            self.assertEqual(network.managed, {})
            self.assertEqual(
                dict(ConfigObj(str(network.config_path))["interfaces"]), {}
            )

    def test_tcp_peer_snapshot_tracks_actual_online_state(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(Path(directory))
            network.core = Mock()
            network.core.get_interface_stats.return_value = {
                "interfaces": [
                    {"type": "TCPClientInterface", "status": True},
                    {"type": "TCPClientInterface", "status": False},
                    {"type": "TCPServerInterface", "status": True},
                    {"type": "AutoInterface", "status": True, "peers": 2},
                ]
            }
            with patch.object(
                network.stats_wake, "wait", side_effect=RuntimeError("end observation")
            ):
                network._observe()
            self.assertEqual(network.snapshot["peers"], 3)
            self.assertEqual(
                [x["peers"] for x in network.snapshot["interfaces"]], [1, 0, 0, 2]
            )
