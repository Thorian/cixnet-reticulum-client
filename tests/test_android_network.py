import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from RNS.Interfaces.AutoInterface import AutoInterface

from android_network import exclude_cellular_discovery


class AndroidDiscoveryTests(unittest.TestCase):
    def test_cellular_interfaces_are_excluded_but_wifi_and_ethernet_remain(self):
        with (
            patch.object(AutoInterface, "ANDROID_IGNORE_IFS", ["lo"]),
            patch(
                "RNS.Interfaces.netinfo.interfaces",
                return_value=[
                    "wlan0",
                    "eth0",
                    "rmnet_data0",
                    "r_rmnet_data1",
                    "ccmni0",
                    "pdp0",
                ],
            ),
        ):
            exclude_cellular_discovery()
            self.assertEqual(
                set(AutoInterface.ANDROID_IGNORE_IFS),
                {"lo", "rmnet_data0", "r_rmnet_data1", "ccmni0", "pdp0"},
            )
