"""Fallback policy: peer presence is not proof of a reachable connection server."""

import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import test_core  # noqa: F401, I001 - bootstrap optional dependency paths first

import RNS

from fallback import NAME, ConnectedTCPInterface, FallbackGateway, validate_gateway
from profiles import ProfileStore


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.now = 100.0
        self.network = SimpleNamespace(
            lock=threading.RLock(), announces={}, core=Mock()
        )
        self.internet = Mock()
        self.internet.prepare.return_value = "default"
        self.gateway = FallbackGateway(self.network, self.internet, lambda: self.now)

    def test_shutdown_releases_queued_and_late_gateway_connections(self):
        queued, late = Mock(), Mock()
        self.internet.open_socket.side_effect = [queued, late]
        self.gateway._connect(0, "localhost", 4242)
        self.gateway.close()
        queued.close.assert_called_once()
        self.gateway._connect(0, "localhost", 4242)
        late.close.assert_called_once()
        self.assertTrue(self.gateway.results.empty())

    def test_failed_socket_setup_counts_as_a_failed_attempt(self):
        connection = self.internet.open_socket.return_value
        connection.settimeout.side_effect = OSError("disconnected")
        self.gateway._connect(0, "localhost", 4242)
        self.gateway._collect(self.now)
        connection.close.assert_called_once()
        self.assertEqual(self.gateway.phase, "retrying")

    def test_preconnected_interface_starts_only_its_existing_socket_reader(self):
        interface = object.__new__(ConnectedTCPInterface)
        with (
            patch.object(interface, "read_loop") as reader,
            patch("fallback.threading.Thread") as thread,
            patch.object(interface, "initial_connect") as connect,
        ):
            interface.final_init()
        thread.assert_called_once_with(target=reader, daemon=True)
        thread.return_value.start.assert_called_once_with()
        connect.assert_not_called()
        self.assertEqual(interface.ic_burst_freq_new, 50)
        self.assertEqual(interface.ic_burst_freq, 50)
        self.assertEqual(interface.ic_max_held_announces, 256)

    def test_gateway_accepts_normal_public_traffic_but_still_limits_floods(self):
        interface = object.__new__(ConnectedTCPInterface)
        interface.ingress_control = True
        interface.ic_new_time = 7200
        interface.ic_burst_active = False
        interface.ic_burst_penalty = 15
        with (
            patch("fallback.threading.Thread"),
            patch.object(interface, "age", return_value=1),
            patch.object(
                interface, "incoming_announce_frequency", return_value=8
            ) as rate,
        ):
            interface.final_init()
            self.assertFalse(interface.should_ingress_limit())
            rate.return_value = 100
            self.assertTrue(interface.should_ingress_limit())
            self.assertTrue(interface.ic_burst_active)

    def test_default_migration_persistence_and_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            store = ProfileStore(directory)
            settings = store.read()["settings"]
            self.assertTrue(settings["fallback"])
            self.assertEqual(
                settings["propagationServers"], ["49ec09143c134d6bb5d8b522c4cefa37"]
            )
            self.assertEqual(
                (settings["fallbackHost"], settings["fallbackPort"]),
                ("gw.cixnet.org", 4242),
            )
            store.save_settings(
                {
                    **settings,
                    "fallback": False,
                    "fallbackHost": "gateway.example.org",
                    "fallbackPort": 4444,
                }
            )
            saved = ProfileStore(directory).read()["settings"]
            self.assertFalse(saved["fallback"])
            self.assertEqual(saved["fallbackHost"], "gateway.example.org")
            for host, port in [
                ("https://example.org", 4242),
                ("bad host", 4242),
                ("...", 4242),
                ("example.org", True),
                ("example.org", 0),
            ]:
                with self.assertRaises(ValueError):
                    validate_gateway(host, port)
            with self.assertRaises(ValueError):
                store.save_settings({**saved, "fallbackHost": "bad/path"})
            self.assertEqual(store.read()["settings"], saved)

    def test_local_peer_alone_does_not_suppress_gateway(self):
        self.network.announces["aa" * 16] = {
            "address": "aa" * 16,
            "kind": "lxmf",
            "received": __import__("time").time(),
        }
        self.now += 16
        with patch("fallback.threading.Thread") as worker:
            self.gateway.tick()
            worker.return_value.start.assert_called_once()
        self.assertEqual(self.gateway.phase, "connecting")
        self.assertFalse(self.gateway.available_server)

    def test_local_server_handover_waits_and_releases_mobile_network(self):
        self.gateway.interface = SimpleNamespace(online=True)
        self.gateway.route = "default"
        self.now += 16
        with patch.object(
            self.gateway,
            "_server",
            return_value={"address": "ab" * 16, "kind": "relay"},
        ):
            self.gateway.tick()
            self.network.core.detach_interface.assert_not_called()
            self.now += 61
            self.gateway.tick()
        self.network.core.detach_interface.assert_called_once_with(NAME)
        self.assertEqual(self.gateway.phase, "local_server")
        self.internet.prepare.assert_called_with(False)

    def test_gateway_paths_do_not_count_as_alternative_server(self):
        import time

        address = "ab" * 16
        self.network.announces[address] = {
            "address": address,
            "kind": "relay",
            "received": time.time(),
        }
        self.gateway.interface = SimpleNamespace(name=NAME, online=True)
        with (
            patch.object(RNS.Transport, "has_path", return_value=True),
            patch.object(
                RNS.Transport, "next_hop_interface", return_value=self.gateway.interface
            ),
        ):
            self.assertIsNone(self.gateway._server(self.now))
        self.assertFalse(self.gateway.probes)

    def test_disabled_or_offline_never_connects_and_stale_socket_is_closed(self):
        self.gateway.configure({"fallback": False})
        self.now += 20
        with patch("fallback.threading.Thread") as worker:
            self.gateway.tick()
            worker.assert_not_called()
        sock = Mock()
        self.gateway.results.put((self.gateway.generation - 1, sock, None))
        self.gateway.tick()
        sock.close.assert_called_once()
        self.gateway.configure({"fallback": True})
        self.internet.prepare.return_value = "waiting"
        self.now += 5
        with patch("fallback.threading.Thread") as worker:
            self.gateway.tick()
            worker.assert_not_called()
        self.assertEqual(self.gateway.phase, "waiting_internet")

    def test_failed_connection_uses_bounded_backoff(self):
        self.gateway.results.put((self.gateway.generation, None, "unreachable"))
        self.gateway._collect(self.now)
        self.assertEqual(self.gateway.next_attempt, self.now + 15)
        self.gateway.results.put((self.gateway.generation, None, "unreachable"))
        self.gateway._collect(self.now)
        self.assertEqual(self.gateway.next_attempt, self.now + 30)
