"""Optional RRC session metadata and plain-text presentation of opaque payloads."""

import json

LIMITS = {
    "max_nick_bytes",
    "max_rooms_per_session",
    "max_room_name_bytes",
    "max_msg_body_bytes",
    "rate_limit_msgs_per_minute",
}


def welcome(body):
    if not isinstance(body, dict):
        return {}, []
    raw = body.get(3)
    limits = (
        {
            key: value
            for key, value in raw.items()
            if key in LIMITS and type(value) is int and 0 < value <= 1000000
        }
        if isinstance(raw, dict)
        else {}
    )
    raw = body.get(2)
    if isinstance(raw, dict):
        capabilities = [
            key
            for key, enabled in raw.items()
            if isinstance(key, str) and enabled is True
        ]
    elif isinstance(raw, list):
        capabilities = raw
    else:
        capabilities = []
    return limits, [item[:128] for item in capabilities if isinstance(item, str)][:64]


def message_text(body):
    if isinstance(body, str):
        return body

    def display(value):
        return {"bytes": value.hex()} if isinstance(value, bytes) else repr(value)[:256]

    try:
        text = json.dumps(body, ensure_ascii=False, default=display)
    except (TypeError, ValueError):
        text = repr(body)
    return "Structured message: " + text[:4000]


def outgoing(text):
    if not isinstance(text, str):
        raise ValueError("Enter a message")
    if text.strip() in ("/me", "/notice"):
        raise ValueError("Add text after the command")
    for command, kind in (("/me ", 22), ("/notice ", 21)):
        if text.startswith(command):
            return kind, text[len(command) :]
    return 20, text


def member_list(body):
    if not isinstance(body, list):
        return None
    return sorted(
        {item.hex() for item in body if isinstance(item, bytes) and len(item) == 16}
    )
