"""Chaquopy byte-stream adapter for the native Android Bluetooth transport."""

import json
import threading
import time

_service = None


def initialise(service):
    global _service
    _service = service


def devices(scan=False):
    if _service is None:
        return dict(supported=False, devices=[])
    result = json.loads(str(_service.bluetoothRadio().devices(scan)))
    if scan and (not result.get("permitted") or not result.get("enabled")):
        _service.requestBluetoothAccess()
    return result


class BluetoothSerial:
    """Expose the serial methods consumed by Reticulum's existing RNode driver."""

    def __init__(self, address, mode):
        if _service is None:
            raise OSError("The Android Bluetooth service is unavailable")
        try:
            self.native = _service.bluetoothRadio().open(address, mode)
        except Exception as error:
            raise OSError(str(error)) from error
        self.buffer = bytearray()
        self.lock = threading.Lock()
        self.checked = 0
        self.opened = True

    @property
    def is_open(self):
        if not self.opened:
            return False
        now = time.monotonic()
        if now - self.checked > 0.25:
            self.opened = bool(self.native.isOpen())
            self.checked = now
        return self.opened

    @property
    def in_waiting(self):
        with self.lock:
            if not self.buffer:
                self.buffer.extend(value & 0xFF for value in self.native.read(4096))
            return len(self.buffer)

    def read(self, count=None):
        if count == 0:
            return b""
        with self.lock:
            if not self.buffer:
                self.buffer.extend(
                    value & 0xFF for value in self.native.awaitRead(4096)
                )
            size = len(self.buffer) if count is None else count
            result = bytes(self.buffer[:size])
            del self.buffer[:size]
            return result

    def write(self, data):
        from java import jarray, jbyte

        try:
            return int(
                self.native.write(
                    jarray(jbyte)([v if v < 128 else v - 256 for v in data])
                )
            )
        except Exception as error:
            raise OSError(str(error)) from error

    def close(self):
        self.opened = False
        self.native.close()
