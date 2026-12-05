"""Decode standard LXMF reactions and bound imported display metadata."""

import math

import LXMF


def decode(fields):
    value = fields.get(LXMF.FIELD_REACTION)
    if not isinstance(value, dict):
        return None
    target, content = value.get(LXMF.REACTION_TO), value.get(LXMF.REACTION_CONTENT)
    if not isinstance(target, bytes) or len(target) != 32:
        return None
    if not isinstance(content, bytes) or len(content) > 32:
        return None
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        return None
    if any(ord(char) < 32 for char in text):
        return None
    return target.hex(), text


def display(metadata, peer):
    values = metadata.get("reactions", {})
    if not isinstance(values, dict):
        return []
    result = []
    for author in ("self", peer):
        item = values.get(author)
        if not isinstance(item, dict):
            continue
        content, timestamp = item.get("content"), item.get("timestamp")
        if (
            isinstance(content, str)
            and len(content.encode("utf-8")) <= 32
            and not any(ord(char) < 32 for char in content)
            and type(timestamp) in (int, float)
            and math.isfinite(timestamp)
        ):
            if content:
                result.append({"author": author, "content": content})
    return result
