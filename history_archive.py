"""Portable history archives. Import never submits messages to the network."""

import base64
import json
import math

from history_formats import MESHCHATX_FORMAT, convert_meshchatx

MAX_BYTES = 16 * 1024 * 1024
MAX_MESSAGES = 10000
FORMAT = "cixnet-history"


def address(value):
    """Validate an identity or destination hash without interpreting it as a path."""
    if not isinstance(value, str) or len(value) != 32:
        raise ValueError("Invalid archive address")
    try:
        if len(bytes.fromhex(value)) != 16:
            raise ValueError()
    except ValueError:
        raise ValueError("Invalid archive address") from None
    return value.lower()


def export_history(messaging, owner):
    """Export all saved conversations for one identity, including attachments."""
    owner = address(owner)
    messages = []
    size = 0
    with messaging.lock:
        rows = messaging.db.execute(
            "SELECT id,peer,direction,content,timestamp,status FROM messages "
            "WHERE owner=? AND direction IN ('in','out') ORDER BY timestamp,rowid LIMIT ?",
            (owner, MAX_MESSAGES + 1),
        ).fetchall()
        if len(rows) > MAX_MESSAGES:
            raise ValueError("This archive exceeds 10,000 messages")
        for ident, peer, direction, content, timestamp, status in rows:
            files = []
            size += len(content.encode("utf-8"))
            for name, data, image, audio in messaging.db.execute(
                "SELECT name,data,image,audio FROM attachments WHERE owner=? AND message=? ORDER BY position",
                (owner, ident),
            ):
                size += (len(data) + 2) // 3 * 4
                if size > MAX_BYTES:
                    raise ValueError("This archive exceeds 16 MB")
                files.append(
                    {
                        "name": name,
                        "data": base64.b64encode(data).decode("ascii"),
                        "image": bool(image),
                        **({"audio": audio} if audio is not None else {}),
                    }
                )
            messages.append(
                dict(
                    id=ident,
                    peer=peer,
                    direction=direction,
                    content=content,
                    timestamp=timestamp,
                    status=status,
                    attachments=files,
                )
            )
        for message in messages:
            metadata = messaging.db.execute(
                "SELECT metadata FROM message_metadata WHERE owner=? AND message=?",
                (owner, message["id"]),
            ).fetchone()
            if metadata:
                message["metadata"] = json.loads(metadata[0])
        peers = {row[1] for row in rows}
        names = {
            peer: name
            for peer, name in messaging.db.execute("SELECT peer,name FROM peer_names")
            if peer in peers
        }
        blocked = messaging.blocked_contacts(owner)
        pinned = messaging.conversations.pins(owner)
    archive = dict(
        format=FORMAT,
        version=1,
        owner=owner,
        messages=messages,
        names=names,
        blocked=blocked,
        pinned=pinned,
    )
    data = json.dumps(archive, ensure_ascii=False, allow_nan=False).encode("utf-8")
    if len(data) > MAX_BYTES:
        raise ValueError("This archive exceeds 16 MB")
    return data


def _prepare_message(row):
    """Validate one message without changing the database."""
    if not isinstance(row, dict):
        raise ValueError("Invalid archived message")
    ident = row.get("id")
    if not isinstance(ident, str) or len(ident) != 64:
        raise ValueError("Invalid message hash")
    try:
        if len(bytes.fromhex(ident)) != 32:
            raise ValueError()
    except ValueError:
        raise ValueError("Invalid message hash") from None
    peer = address(row.get("peer"))
    direction, content, timestamp = (
        row.get("direction"),
        row.get("content"),
        row.get("timestamp"),
    )
    if direction not in ("in", "out") or not isinstance(content, str):
        raise ValueError("Invalid message content or direction")
    if (
        type(timestamp) not in (int, float)
        or not 0 <= timestamp <= 253402300799
        or not math.isfinite(timestamp)
    ):
        raise ValueError("Invalid message timestamp")
    decoded = _decode_attachments(row.get("attachments", []))
    metadata = row.get("metadata", {})
    if not isinstance(metadata, dict):
        raise ValueError("Invalid message metadata")
    try:
        metadata_json = json.dumps(metadata, ensure_ascii=False, allow_nan=False)
    except (ValueError, TypeError):
        raise ValueError("Invalid message metadata") from None
    return (ident.lower(), peer, direction, content, timestamp, decoded, metadata_json)


def _decode_attachments(files):
    if not isinstance(files, list) or len(files) > 100:
        raise ValueError("Invalid attachment list")
    decoded = []
    for item in files:
        if not isinstance(item, dict):
            raise ValueError("Invalid attachment")
        name, encoded, image = item.get("name"), item.get("data"), item.get("image")
        if (
            not isinstance(name, str)
            or not 1 <= len(name) <= 255
            or any(ord(c) < 32 for c in name)
        ):
            raise ValueError("Invalid attachment name")
        if not isinstance(encoded, str) or not isinstance(image, bool):
            raise ValueError("Invalid attachment data")
        try:
            data = base64.b64decode(encoded, validate=True)
        except ValueError:
            raise ValueError("Invalid attachment encoding") from None
        audio = item.get("audio")
        if audio is not None and (
            type(audio) is not int or not 0 <= audio <= 255 or image
        ):
            raise ValueError("Invalid archived audio mode")
        decoded.append((name, data, int(image), audio))
    return decoded


def import_history(messaging, owner, text):
    """Validate the entire archive before merging it in one database transaction."""
    owner = address(owner)
    if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError("Choose a history archive smaller than 16 MB")
    archive = json.loads(text)
    if isinstance(archive, dict) and archive.get("format") == MESHCHATX_FORMAT:
        archive = convert_meshchatx(archive, owner, MAX_MESSAGES)
    if (
        not isinstance(archive, dict)
        or archive.get("format") != FORMAT
        or archive.get("version") != 1
    ):
        raise ValueError("Unsupported history archive format or version")
    if archive.get("owner") != owner:
        raise ValueError(
            "Import the archive's identity first, then restore its history"
        )
    rows = archive.get("messages")
    if not isinstance(rows, list) or len(rows) > MAX_MESSAGES:
        raise ValueError("Invalid archive message list")
    prepared = [_prepare_message(row) for row in rows]
    names, blocked = archive.get("names", {}), archive.get("blocked", [])
    if (
        not isinstance(names, dict)
        or len(names) > MAX_MESSAGES
        or not isinstance(blocked, list)
        or len(blocked) > MAX_MESSAGES
    ):
        raise ValueError("Invalid contact list")
    for peer, name in names.items():
        address(peer)
        if (
            not isinstance(name, str)
            or not 1 <= len(name) <= 256
            or any(ord(c) < 32 for c in name)
        ):
            raise ValueError("Invalid contact name")
    blocked = [address(peer) for peer in blocked]
    pinned = archive.get("pinned", [])
    if not isinstance(pinned, list) or len(pinned) > 100:
        raise ValueError("Invalid pinned contact list")
    pinned = [address(peer) for peer in pinned]
    added = 0
    with messaging.lock, messaging.db:
        pinned = sorted(set(pinned) | set(messaging.conversations.pins(owner)))
        if len(pinned) > 100:
            raise ValueError("You can pin up to 100 conversations")
        messaging.db.executemany(
            "INSERT OR IGNORE INTO pinned_contacts VALUES (?,?)",
            [(owner, peer) for peer in pinned],
        )
        for ident, peer, direction, content, timestamp, files, metadata in prepared:
            inserted = messaging.db.execute(
                "INSERT OR IGNORE INTO messages VALUES (?,?,?,?,?,?,?)",
                (ident, owner, peer, direction, content, timestamp, "imported"),
            ).rowcount
            if inserted:
                added += 1
                if metadata != "{}":
                    messaging.db.execute(
                        "INSERT INTO message_metadata VALUES (?,?,?)",
                        (owner, ident, metadata),
                    )
                for position, (name, data, image, audio) in enumerate(files):
                    messaging.db.execute(
                        "INSERT INTO attachments (owner,message,position,name,data,image,audio) VALUES (?,?,?,?,?,?,?)",
                        (owner, ident, position, name, data, image, audio),
                    )
        messaging.db.executemany(
            "INSERT OR IGNORE INTO peer_names VALUES (?,?)", names.items()
        )
        messaging.db.executemany(
            "INSERT OR IGNORE INTO blocked_contacts VALUES (?,?)",
            [(owner, peer) for peer in blocked],
        )
    with messaging.lock:
        messaging.peer_names = dict(
            messaging.db.execute("SELECT peer,name FROM peer_names")
        )
    return {"imported": added, "skipped": len(prepared) - added}
