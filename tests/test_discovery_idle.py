import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from network import DISCOVERY_IDLE_SECONDS, MessagingAnnounces, Network


class DiscoveryIdleTests(unittest.TestCase):
    def test_statistics_resume_after_a_temporary_read_failure(self):
        class StopObserver(BaseException):
            pass

        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.phase = "running"
            network.core = Mock()
            network.core.get_interface_stats.side_effect = [
                OSError("busy"),
                {"rxb": 42},
            ]
            network.stats_wake = Mock()
            network.stats_wake.wait.side_effect = [False, StopObserver()]
            with (
                self.assertLogs("network", level="WARNING"),
                self.assertRaises(StopObserver),
            ):
                network._observe()
            self.assertEqual(network.snapshot["rx"], 42)
            self.assertEqual(network.phase, "running")

    def test_rejected_configuration_allows_startup_retry(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            with patch("network.definitions", side_effect=ValueError("bad interface")):
                with self.assertRaisesRegex(ValueError, "bad interface"):
                    network.start()
            self.assertEqual(network.phase, "not_started")
            with patch.object(network, "_start") as start:
                network.start(local=False)
                start.assert_called_once()

    def test_connection_window_expires_without_reconnect_extensions(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.last_user_activity = -10000
            with patch("network.time.monotonic", return_value=2000):
                network.connection_activity()
                self.assertTrue(network.discovery_active())
                self.assertEqual(network.connection_discovery_until, 2600)
            with patch("network.time.monotonic", return_value=2500):
                network.connection_activity()
                self.assertEqual(network.connection_discovery_until, 2600)
            with patch("network.time.monotonic", return_value=2600):
                self.assertFalse(network.discovery_active())
            with patch("network.time.monotonic", return_value=3800):
                network.connection_activity()
                self.assertTrue(network.discovery_active())

    def test_radio_reconnect_and_profile_change_wake_only_on_transitions(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.connection_activity = Mock()
            radio = dict(
                name="RNode",
                type="RNodeInterface",
                online=True,
                radio={"frequency": 915000000},
            )
            network.observe_radio_connections([radio])
            network.observe_radio_connections([radio])
            self.assertEqual(network.connection_activity.call_count, 1)
            network.observe_radio_connections([])
            network.observe_radio_connections([radio])
            radio["radio"]["frequency"] = 914875000
            network.observe_radio_connections([radio])
            self.assertEqual(network.connection_activity.call_count, 3)

    def test_idle_detaches_only_discovery_and_activity_resumes_it(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.core = Mock()
            network.station_handler = Mock()
            network.discovery_listening = True
            network.last_user_activity = 100
            with (
                patch(
                    "network.time.monotonic", return_value=100 + DISCOVERY_IDLE_SECONDS
                ),
                patch("network.RNS.Transport.deregister_announce_handler") as remove,
                patch("network.RNS.Transport.register_announce_handler") as add,
            ):
                network.update_discovery_activity()
                self.assertFalse(network.discovery_listening)
                self.assertEqual(
                    [c.args[0] for c in remove.call_args_list],
                    [network, network.station_handler],
                )
                network.update_discovery_activity()
                self.assertEqual(remove.call_count, 2)
                network.user_activity()
                self.assertTrue(network.discovery_listening)
                self.assertEqual(add.call_count, 2)

    def test_sleep_skips_pending_discovery_but_keeps_mailbox_callback(self):
        with tempfile.TemporaryDirectory() as directory:
            network = Network(directory)
            network.last_user_activity = 0
            network.on_destination = Mock()
            address = bytes.fromhex("ab" * 16)
            with patch("network.time.monotonic", return_value=DISCOVERY_IDLE_SECONDS):
                network.received_announce(address, None, b"ignored")
                self.assertEqual(network.announces, {})
                handler = MessagingAnnounces(network, "lxmf.propagation")
                handler.received_announce(address, None, b"")
                network.on_destination.assert_called_once_with(address.hex())


if __name__ == "__main__":
    unittest.main()
