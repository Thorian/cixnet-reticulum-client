"""RRC v1 envelopes, independently implemented from rrc.kc1awv.net."""

import io
import secrets
import time

import cbor2

HELLO, WELCOME, JOIN, JOINED, PART, PARTED = 1, 2, 10, 11, 12, 13
MSG, NOTICE, ACTION, PING, PONG, ERROR = 20, 21, 22, 30, 31, 40
TYPES = {
    HELLO,
    WELCOME,
    JOIN,
    JOINED,
    PART,
    PARTED,
    MSG,
    NOTICE,
    ACTION,
    PING,
    PONG,
    ERROR,
}


def room_name(value):
    if not isinstance(value, str):
        raise ValueError("Enter a room name")
    value = value.strip().lower()
    if not value or len(value.encode("utf-8")) > 64 or any(ord(c) < 33 for c in value):
        raise ValueError("Room names must be 1–64 bytes without spaces")
    return value


def envelope(kind, identity, room=None, body=None, nick=None):
    result = {
        0: 1,
        1: kind,
        2: secrets.token_bytes(8),
        3: int(time.time() * 1000),
        4: identity,
    }
    if room is not None:
        result[5] = room_name(room)
    if body is not None:
        result[6] = body
    if nick:
        result[7] = nick.encode("utf-8")[:32].decode("utf-8", errors="ignore")
    return result


def decode(data):
    # Link packets are bounded before decoding; resources are not accepted.
    if not isinstance(data, bytes) or len(data) > 4096:
        raise ValueError("Oversized RRC packet")
    stream = io.BytesIO(data)
    value = cbor2.CBORDecoder(stream).decode()
    if stream.read(1) or not isinstance(value, dict):
        raise ValueError("Invalid RRC envelope")
    if (
        type(value.get(0)) is not int
        or value.get(0) != 1
        or type(value.get(1)) is not int
        or not isinstance(value.get(2), bytes)
        or len(value[2]) != 8
        or type(value.get(3)) is not int
        or value[3] < 0
        or not isinstance(value.get(4), bytes)
        or len(value[4]) != 16
    ):
        raise ValueError("Invalid RRC envelope fields")
    if 5 in value:
        value[5] = room_name(value[5])
    return value


def encode(value, limit):
    data = cbor2.dumps(value, canonical=True)
    if len(data) > limit:
        raise ValueError("Message is too large for this link; shorten it")
    return data


def hub_name(data):
    try:
        value = cbor2.loads(data) if data and len(data) <= 4096 else None
        name = value.get("hub") if isinstance(value, dict) else None
        return name[:128] if isinstance(name, str) else None
    except (ValueError, cbor2.CBORDecodeError):
        return None
