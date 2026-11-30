"""USB RNode profiles, independent of interface attachment and UI code."""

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
    if not isinstance(port, str) or not re.fullmatch(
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
    if RNS.vendor.platformutils.is_android():
        raise ValueError("USB RNode support currently requires Windows or Linux")
    return dict(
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
