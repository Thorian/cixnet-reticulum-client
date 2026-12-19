"""Native Bluetooth byte conversion and the narrow upstream transport hook."""

import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from android_rnode_build import native_bluetooth_driver

ROOT = Path(__file__).resolve().parents[1]

spec = importlib.util.spec_from_file_location(
    "cixnet_test_bluetooth", ROOT / "android/app/src/main/python/android_bluetooth.py"
)
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class BluetoothTests(unittest.TestCase):
    def test_serial_adapter_preserves_binary_bytes_and_propagates_close(self):
        native = Mock()
        native.read.return_value = [-64, 0, -37, -1, 127]
        native.awaitRead.return_value = [-64, 0, -37, -1, 127]
        native.isOpen.return_value = True
        native.write.side_effect = lambda data: len(data)
        service = Mock()
        service.bluetoothRadio.return_value.open.return_value = native
        bridge.initialise(service)
        stream = bridge.BluetoothSerial("AA:BB:CC:DD:EE:FF", "ble")
        self.assertTrue(stream.is_open)
        self.assertEqual(stream.read(0), b"")
        native.awaitRead.assert_not_called()
        self.assertEqual(stream.in_waiting, 5)
        self.assertEqual(stream.read(2), b"\xc0\x00")
        self.assertEqual(stream.in_waiting, 3)
        self.assertEqual(stream.read(20), b"\xdb\xff\x7f")
        java = types.SimpleNamespace(jbyte=object(), jarray=lambda kind: list)
        with patch.dict(sys.modules, java=java):
            self.assertEqual(stream.write(b"\xc0\x00\xdb\xff"), 4)
        native.write.assert_called_once_with([-64, 0, -37, -1])
        self.assertEqual(stream.read(), b"\xc0\x00\xdb\xff\x7f")
        native.awaitRead.return_value = []
        with patch.object(bridge.time, "sleep") as pause:
            self.assertEqual(stream.read(), b"")
            pause.assert_not_called()
        native.awaitRead.assert_called_with(4096)
        stream.close()
        with patch.object(bridge.time, "monotonic", return_value=stream.checked + 1):
            self.assertFalse(stream.is_open)
        native.close.assert_called_once()

    def test_permission_request_is_only_made_for_an_explicit_scan(self):
        service = Mock()
        service.bluetoothRadio.return_value.devices.return_value = (
            '{"supported":true,"permitted":false,"enabled":false,"devices":[]}'
        )
        bridge.initialise(service)
        bridge.devices()
        service.requestBluetoothAccess.assert_not_called()
        bridge.devices(scan=True)
        service.requestBluetoothAccess.assert_called_once()

    def test_staged_driver_uses_native_stream_without_kivy_dependencies(self):
        import RNS

        source = (
            Path(RNS.__file__).parent / "Interfaces/Android/RNodeInterface.py"
        ).read_text("utf-8")
        staged = native_bluetooth_driver(source)
        module = types.ModuleType("cixnet_test_native_driver")
        exec(compile(staged, "RNodeInterface.py", "exec"), module.__dict__)
        driver = module.RNodeInterface
        native = Mock(is_open=True)
        adapter = types.SimpleNamespace(BluetoothSerial=Mock(return_value=native))
        config = dict(
            name="Bluetooth test",
            native_bluetooth="AA:BB:CC:DD:EE:FF",
            native_bluetooth_mode="ble",
            port="AA:BB:CC:DD:EE:FF",
            frequency=915000000,
            bandwidth=500000,
            txpower=0,
            spreadingfactor=10,
            codingrate=5,
        )
        with (
            patch("RNS.vendor.platformutils.is_android", return_value=True),
            patch.object(RNS.Reticulum, "get_instance", return_value=Mock()),
            patch.dict(sys.modules, android_bluetooth=adapter),
            patch.object(driver, "configure_device") as configure,
        ):
            radio = driver(RNS.Transport, config)
        self.assertIs(radio.serial, native)
        self.assertEqual(radio.timeout, 1500)
        adapter.BluetoothSerial.assert_called_once_with("AA:BB:CC:DD:EE:FF", "ble")
        configure.assert_called_once()
        # A missing radio never opened a stream, but disabling it must still work.
        radio.serial = None
        radio.online = False
        radio.detach()
        self.assertTrue(radio.detached)
        self.assertFalse(radio.online)
        radio.serial = Mock(is_open=False)
        radio.detach()
        radio.serial.close.assert_called_once()
        with patch.object(module.time, "sleep"):
            with patch.object(radio, "open_port") as reopen:
                radio.reconnect_port()
        reopen.assert_not_called()
        with self.assertRaises(ValueError):
            native_bluetooth_driver(
                source.replace("def open_port(self):", "def upstream_changed(self):")
            )
