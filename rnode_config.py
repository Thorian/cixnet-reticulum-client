"""RNode profiles, independent of interface attachment and UI code."""

import re

import RNS

BANDS = {
    "400": (420000000, 520000000),
    "900": (850000000, 950000000),
    "2400": (2400000000, 2500000000),
}
BANDWIDTHS = {7800, 10400, 15600, 20800, 31250, 41700, 62500, 125000, 250000, 500000}


def validate_rnode(item):
    port = item.get("serialPort")
    transport = item.get("transport", "usb")
    if transport not in ("usb", "ble", "classic"):
        raise ValueError("Choose USB, Bluetooth LE or Bluetooth Classic")
    if transport != "usb":
        if not isinstance(port, str) or not re.fullmatch(
            r"(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}", port
        ):
            raise ValueError("Choose a Bluetooth radio or enter its MAC address")
    elif not isinstance(port, str) or not re.fullmatch(
        r"COM[1-9][0-9]{0,3}|/dev/(?:ttyUSB[0-9]+|ttyACM[0-9]+|cu\.[A-Za-z0-9_-]+|serial/by-id/[A-Za-z0-9_.:+-]+)",
        port,
    ):
        raise ValueError("Choose a USB serial port, such as COM3 or /dev/ttyUSB0")
    band = item.get("band")
    if band not in BANDS:
        raise ValueError("Select the RNode hardware band")
    for name, low, high in (
        ("frequency", *BANDS[band]),
        ("txpower", 0, 22),
        ("sf", 5, 12),
        ("cr", 5, 8),
    ):
        value = item.get(name)
        if type(value) is not int or not low <= value <= high:
            raise ValueError(f"RNode {name} must be between {low} and {high}")
    if type(item.get("bandwidth")) is not int or item["bandwidth"] not in BANDWIDTHS:
        raise ValueError("Choose a supported LoRa bandwidth")
    if type(item.get("receiveOnly", False)) is not bool:
        raise ValueError("Receive-only choice must be true or false")


def definition(item):
    validate_rnode(item)
    android = RNS.vendor.platformutils.is_android()
    transport = item.get("transport", "usb")
    if android and transport == "usb":
        raise ValueError("Choose Bluetooth for an Android RNode")
    if not android and transport != "usb":
        raise ValueError("Bluetooth RNode connections currently require Android")
    result = dict(
        type="RNodeInterface",
        enabled="Yes",
        port=item["serialPort"],
        frequency=item["frequency"],
        bandwidth=item["bandwidth"],
        txpower=item["txpower"],
        spreadingfactor=item["sf"],
        codingrate=item["cr"],
        outgoing="No" if item.get("receiveOnly") else "Yes",
        mode="internal",
    )
    if android:
        result.update(
            native_bluetooth=item["serialPort"].upper(), native_bluetooth_mode=transport
        )
    return result


def bluetooth_devices(scan=False):
    if not RNS.vendor.platformutils.is_android():
        return dict(supported=False, permitted=False, enabled=False, devices=[])
    from android_bluetooth import devices

    return devices(scan)


def ports():
    if RNS.vendor.platformutils.is_android():
        return {"supported": False, "ports": []}
    from serial.tools.list_ports import comports

    return {
        "supported": True,
        "ports": [
            {"port": p.device, "description": p.description}
            for p in comports()
            if p.vid is not None
        ],
    }
