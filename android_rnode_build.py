"""Small Chaquopy transport hook in the staged upstream Android RNode driver."""


def native_bluetooth_driver(source):
    changes = [
        (
            '        allow_bluetooth = c.as_bool("allow_bluetooth")',
            '        self.native_bluetooth = c.get("native_bluetooth")\n'
            '        self.native_bluetooth_mode = c.get("native_bluetooth_mode", "ble")\n'
            '        allow_bluetooth = c.as_bool("allow_bluetooth")',
        ),
        (
            "            if importlib.util.find_spec('usbserial4a') != None:",
            "            if self.native_bluetooth:\n"
            "                import serial\n"
            '                self.parity = "N"\n'
            "                self.bt_manager = None\n"
            "            elif importlib.util.find_spec('usbserial4a') != None:",
        ),
        (
            "    def open_port(self):\n",
            "    def open_port(self):\n"
            "        if self.native_bluetooth:\n"
            "            from android_bluetooth import BluetoothSerial\n"
            "            self.timeout = 1500\n"
            "            self.serial = BluetoothSerial(self.native_bluetooth, self.native_bluetooth_mode)\n"
            "            if self.detached:\n"
            "                self.serial.close()\n"
            '                raise OSError("Radio was removed while connecting")\n'
            "            return\n",
        ),
        (
            "        if self.use_tcp:\n            tcp_detect_timeout = 5.0",
            "        if self.use_tcp or self.native_bluetooth:\n            tcp_detect_timeout = 5.0",
        ),
        (
            "            while not self.online and len(self.hw_errors) == 0:",
            "            while not self.detached and not self.online and len(self.hw_errors) == 0:",
        ),
    ]
    for before, after in changes:
        if source.count(before) != 1:
            raise ValueError(
                "The upstream Android RNode driver changed; review the native Bluetooth hook"
            )
        source = source.replace(before, after, 1)
    compile(source, "RNodeInterface.py", "exec")
    return source
