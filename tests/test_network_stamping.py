import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from network import Network


class NetworkStampTests(unittest.TestCase):
    def test_receiver_enables_network_stamp_generation(self):
        with tempfile.TemporaryDirectory() as directory:
            receiver = SimpleNamespace(
                data=Path(directory),
                config_path=Path(directory) / "config",
                managed={},
                test_listen=None,
                test_connect=None,
                transport_enabled=False,
                stations=Mock(),
                lock=threading.RLock(),
                _observe=Mock(),
                phase="starting",
            )
            with (
                patch("network.write_config"),
                patch("network.RNS.Reticulum") as core,
                patch("network.RNS.Transport.register_announce_handler"),
                patch("RNS.Discovery.InterfaceAnnounceHandler"),
                patch("network.threading.Thread"),
            ):
                Network._start(receiver)
                core.assert_called_once_with(
                    configdir=str(Path(directory) / "network"),
                    loglevel=3,
                    enable_stamping=True,
                )
                self.assertEqual(receiver.phase, "running")
