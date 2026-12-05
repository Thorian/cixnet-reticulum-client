"""Standard LXMF quoted replies, stored alongside archived message metadata."""

import json

import LXMF


def from_fields(fields):
    target = fields.get(LXMF.FIELD_REPLY_TO)
    quote = fields.get(LXMF.FIELD_REPLY_QUOTE, b"")
    if not isinstance(target, bytes) or len(target) != 32:
        return None
    if not isinstance(quote, bytes) or len(quote) > 4000:
        return None
    try:
        return {"id": target.hex(), "quote": quote.decode("utf-8")}
    except UnicodeDecodeError:
        return None


def save(db, owner, message, fields):
    reply = from_fields(fields)
    if reply is None:
        return
    row = db.execute(
        "SELECT metadata FROM message_metadata WHERE owner=? AND message=?",
        (owner, message),
    ).fetchone()
    metadata = json.loads(row[0]) if row else {}
    metadata["reply"] = reply
    db.execute(
        "INSERT OR REPLACE INTO message_metadata VALUES (?,?,?)",
        (owner, message, json.dumps(metadata)),
    )


def read(metadata):
    """Validate imported metadata before exposing it to the conversation UI."""
    reply = metadata.get("reply")
    if not isinstance(reply, dict):
        return None
    target, quote = reply.get("id"), reply.get("quote")
    if not isinstance(target, str) or len(target) != 64:
        return None
    try:
        if len(bytes.fromhex(target)) != 32:
            return None
    except ValueError:
        return None
    if not isinstance(quote, str) or len(quote.encode("utf-8")) > 4000:
        return None
    return {"id": target.lower(), "quote": quote}
