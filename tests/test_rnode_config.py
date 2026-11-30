"""USB profile validation and translated Reticulum settings."""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from interface_config import definitions, validate_interfaces
from rnode_config import ports


def profile(**changes):
    return dict(
        name="USB radio",
        type="RNodeInterface",
        enabled=True,
        serialPort="COM3",
        band="900",
        frequency=915000000,
        bandwidth=500000,
        sf=10,
        cr=5,
        txpower=0,
        receiveOnly=True,
        **changes,
    )


class RNodeConfigTests(unittest.TestCase):
    def test_definition_preserves_radio_values_and_receive_only(self):
        config = definitions(False, [profile()])["ciXnet USB radio"]
        self.assertEqual(config["port"], "COM3")
        self.assertEqual(config["spreadingfactor"], 10)
        self.assertEqual(config["outgoing"], "No")
        self.assertEqual(config["mode"], "internal")
        self.assertEqual(definitions(False, [{**profile(), "enabled": False}]), {})

    def test_invalid_profiles_and_duplicate_ports_are_rejected(self):
        for changes in (
            {"frequency": 433000000},
            {"frequency": True},
            {"sf": 13},
            {"cr": 4},
            {"bandwidth": 12345},
            {"txpower": 23},
            {"serialPort": "COM3\n[evil]"},
            {"serialPort": "/dev/null"},
            {"receiveOnly": "yes"},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_interfaces([{**profile(), **changes}])
        with self.assertRaises(ValueError):
            validate_interfaces(
                [profile(), {**profile(), "name": "Other radio", "serialPort": "COM3"}]
            )
        validate_interfaces([{**profile(), "serialPort": "/dev/ttyUSB0"}])

    def test_android_usb_is_rejected_before_upstream_driver_can_panic(self):
        with patch("RNS.vendor.platformutils.is_android", return_value=True):
            self.assertFalse(ports()["supported"])
            with self.assertRaises(ValueError):
                definitions(False, [profile()])
