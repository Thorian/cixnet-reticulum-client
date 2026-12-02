"""Validated LAN/TCP definitions for our private Reticulum configuration."""

import math
import re

from RNS.vendor.configobj import ConfigObj

INTERFACE_TYPES = (
    "AutoInterface",
    "TCPClientInterface",
    "TCPServerInterface",
    "BackboneInterface",
    "UDPInterface",
    "SerialInterface",
    "KISSInterface",
    "AX25KISSInterface",
    "RNodeInterface",
)


def validate_options(options):
    """Accept scalar Reticulum fields, never nested sections or plugin types."""
    if not isinstance(options, dict) or len(options) > 80:
        raise ValueError("Advanced options must be an object with at most 80 fields")
    for key, value in options.items():
        if (
            not isinstance(key, str)
            or not re.fullmatch(r"[a-z][a-z0-9_]{0,63}", key)
            or key in ("type", "enabled", "interface_enabled", "location_cmd")
        ):
            raise ValueError("Invalid advanced interface option")
        if isinstance(value, list) and len(value) <= 64:
            if all(
                isinstance(v, str) and len(v) <= 253 and not any(ord(c) < 32 for c in v)
                for v in value
            ):
                continue
        if isinstance(value, float) and not math.isfinite(value):
            raise ValueError("Interface numbers must be finite")
        if type(value) not in (str, int, float, bool):
            raise ValueError("Interface options must be text, numbers, or booleans")
        if len(str(value)) > 4096 or any(ord(c) < 32 for c in str(value)):
            raise ValueError("Interface options cannot contain control characters")


def validate_interfaces(interfaces):
    """Validate interface drafts before any network configuration is changed."""
    if not isinstance(interfaces, list) or len(interfaces) > 30:
        raise ValueError("Choose at most 30 interfaces")
    names = set()
    radio_ports = set()
    for item in interfaces:
        if not isinstance(item, dict) or item.get("type") not in INTERFACE_TYPES:
            raise ValueError("Unsupported interface type")
        validate_options(item.get("options", {}))
        name = item.get("name")
        if (
            not isinstance(name, str)
            or not 1 <= len(name.strip()) <= 60
            or not re.fullmatch(r"[\w .-]+", name)
        ):
            raise ValueError(
                "Interface names may use letters, numbers, spaces, dots, hyphens, and underscores"
            )
        if name.casefold() in names:
            raise ValueError("Interface names must be unique")
        names.add(name.casefold())
        if "enabled" in item and type(item["enabled"]) is not bool:
            raise ValueError("Interface enabled must be true or false")
        if item["type"] in (
            "TCPClientInterface",
            "TCPServerInterface",
            "BackboneInterface",
        ) and item.get("enabled", bool(item.get("host"))):
            if not isinstance(item.get("host"), str) or not re.fullmatch(
                r"[A-Za-z0-9_.:-]{1,253}", item["host"]
            ):
                raise ValueError("Enter a hostname or IP address without a URL scheme")
            if type(item.get("port")) is not int or not 1 <= item["port"] <= 65535:
                raise ValueError("TCP port must be 1–65535")
        if item["type"] == "RNodeInterface" and item.get("enabled", False):
            from rnode_config import validate_rnode

            if set(item.get("options", {})) & {
                "port",
                "frequency",
                "bandwidth",
                "spreadingfactor",
                "codingrate",
                "txpower",
                "outgoing",
                "native_bluetooth",
                "native_bluetooth_mode",
            }:
                raise ValueError(
                    "Use the radio controls for port, frequency, modulation, and power"
                )
            validate_rnode(item)
            port = item["serialPort"].casefold()
            if port in radio_ports:
                raise ValueError(
                    "A radio connection can only be used by one enabled RNode"
                )
            radio_ports.add(port)


def definitions(local, interfaces, local_options=None):
    """Translate validated interface settings into Reticulum configuration entries."""
    validate_interfaces(interfaces)
    validate_options(local_options or {})
    result = {}
    if local:
        result["Local network"] = {
            "type": "AutoInterface",
            "enabled": "Yes",
            **(local_options or {}),
        }
    for item in interfaces:
        if item["type"] == "TCPClientInterface" and item.get(
            "enabled", bool(item.get("host"))
        ):
            result["ciXnet " + item["name"]] = {
                "type": "TCPClientInterface",
                "enabled": "Yes",
                "target_host": item["host"],
                "target_port": item["port"],
            }
        elif item["type"] == "RNodeInterface" and item.get("enabled", False):
            from rnode_config import definition

            result["ciXnet " + item["name"]] = definition(item)
        elif item.get("enabled", False):
            entry = {"type": item["type"], "enabled": "Yes"}
            if item["type"] == "TCPServerInterface":
                entry.update(listen_ip=item["host"], listen_port=item["port"])
            elif item["type"] == "BackboneInterface":
                entry.update(remote=item["host"], target_port=item["port"])
            result["ciXnet " + item["name"]] = entry
        name = "ciXnet " + item["name"]
        if name in result:
            result[name].update(item.get("options", {}))
    return result


def write_config(
    path, managed, test_listen=None, test_connect=None, transport_enabled=False
):
    """ConfigObj quotes values; never concatenate user input into config text."""
    config = ConfigObj(encoding="utf-8")
    config.filename = str(path.with_suffix(".tmp"))
    config["reticulum"] = {
        "enable_transport": "Yes" if transport_enabled else "No",
        "share_instance": "No",
        "enable_interface_management": "Yes",
    }
    # One worker bounds CPU use on client devices without lowering stamp strength.
    config["stamps"] = {"max_workers": 1, "worker_niceness": 16}
    config["logging"] = {"loglevel": 3}
    config["interfaces"] = dict(managed)
    if test_listen:
        config["interfaces"]["Local test listener"] = {
            "type": "TCPServerInterface",
            "enabled": "Yes",
            "listen_ip": "127.0.0.1",
            "listen_port": test_listen,
        }
    if test_connect:
        config["interfaces"]["Local test connection"] = {
            "type": "TCPClientInterface",
            "enabled": "Yes",
            "target_host": "127.0.0.1",
            "target_port": test_connect,
        }
    config.write()
    path.with_suffix(".tmp").replace(path)
