"""Convert a closed Sideband or original MeshChat database to a ciXnet archive."""

import argparse
import base64
import json
import sqlite3
import tempfile
import time
from pathlib import Path

import LXMF
import RNS
from RNS.vendor import umsgpack

from history_archive import (
    MAX_BYTES,
    MAX_MESSAGES,
    address,
    export_history,
    import_history,
)
from history_formats import convert_meshchatx
from messaging import Messaging


def _table(db, name):
    row = db.execute("SELECT type FROM sqlite_master WHERE name=?", (name,)).fetchone()
    if row != ("table",):
        raise ValueError(f"Missing database table: {name}")


def _sideband_attachments(message):
    """Convert file and image fields to the history archive format."""
    fields = message.fields or {}
    files = []
    for field, image in (
        (LXMF.FIELD_FILE_ATTACHMENTS, False),
        (LXMF.FIELD_IMAGE, True),
    ):
        value = fields.get(field)
        if value is None:
            continue
        entries = [value] if image else value
        if not isinstance(entries, list):
            raise ValueError("Invalid Sideband attachments")
        for entry in entries:
            if (
                not isinstance(entry, (list, tuple))
                or len(entry) != 2
                or not isinstance(entry[0], str)
                or not isinstance(entry[1], bytes)
            ):
                raise ValueError("Invalid Sideband attachment")
            name = (
                "image."
                + (
                    entry[0]
                    if entry[0] in ("png", "jpg", "jpeg", "webp", "gif")
                    else "bin"
                )
                if image
                else entry[0]
            )
            files.append(
                dict(
                    name=name,
                    data=base64.b64encode(entry[1]).decode("ascii"),
                    image=image,
                )
            )
    return files


def _sideband_names(db):
    """Read optional conversation names from the source database."""
    names = {}
    if db.execute("SELECT type FROM sqlite_master WHERE name='conv'").fetchone() == (
        "table",
    ):
        for peer, name in db.execute(
            "SELECT dest_context,name FROM conv LIMIT ?", (MAX_MESSAGES + 1,)
        ):
            if name:
                names[peer.hex()] = (
                    name.decode("utf-8") if isinstance(name, bytes) else name
                )
        if len(names) > MAX_MESSAGES:
            raise ValueError("Too many Sideband contacts")
    return names


def _sideband(db, owner):
    _table(db, "lxm")
    local = RNS.Destination.hash_from_name_and_identity(
        "lxmf.delivery", bytes.fromhex(owner)
    )
    messages = []
    rows = db.execute(
        "SELECT lxm_hash,dest,source,method,data,extra FROM lxm LIMIT ?",
        (MAX_MESSAGES + 1,),
    )
    size = 0
    for index, (ident, destination, source, method, data, extra) in enumerate(rows):
        if index >= MAX_MESSAGES:
            raise ValueError("The database exceeds 10,000 messages")
        if not isinstance(data, bytes) or (
            extra is not None and not isinstance(extra, bytes)
        ):
            raise ValueError("Invalid Sideband record")
        size += len(data) + len(extra or b"")
        if size > MAX_BYTES:
            raise ValueError("Selected messages exceed 16 MB")
        if source == local:
            direction, peer = "out", destination
        elif destination == local:
            direction, peer = "in", source
        else:
            raise ValueError(
                "Sideband history does not belong to the selected identity"
            )
        if not isinstance(data, bytes) or len(data) > MAX_BYTES:
            raise ValueError("Invalid Sideband message data")
        packed = data
        if method == LXMF.LXMessage.PAPER:
            try:
                paper = umsgpack.unpackb(data)
            except Exception as error:
                raise ValueError("Invalid Sideband paper message") from error
            if (
                not isinstance(paper, list)
                or len(paper) != 2
                or not isinstance(paper[0], bytes)
            ):
                raise ValueError("Invalid Sideband paper message")
            packed = paper[0]
        try:
            message = LXMF.LXMessage.unpack_from_bytes(packed, original_method=method)
        except Exception as error:
            raise ValueError("Could not decode a Sideband LXMF message") from error
        if (
            message.hash != ident
            or message.source_hash != source
            or message.destination_hash != destination
        ):
            raise ValueError("Sideband message does not match its database record")
        files = _sideband_attachments(message)
        metadata = {
            "source_format": "sideband/sqlite-lxm",
            "packed_record": base64.b64encode(data).decode("ascii"),
            "method": method,
        }
        if extra is not None:
            if not isinstance(extra, bytes):
                raise ValueError("Invalid Sideband message extras")
            metadata["extras"] = base64.b64encode(extra).decode("ascii")
        audio = (message.fields or {}).get(LXMF.FIELD_AUDIO)
        if audio is not None:
            if (
                not isinstance(audio, (list, tuple))
                or len(audio) != 2
                or type(audio[0]) is not int
                or not isinstance(audio[1], bytes)
            ):
                raise ValueError("Invalid Sideband audio")
            files.append(
                dict(
                    name="voice.opus" if audio[0] == 16 else "voice.audio",
                    data=base64.b64encode(audio[1]).decode("ascii"),
                    image=False,
                    audio=audio[0],
                )
            )
        messages.append(
            dict(
                id=ident.hex(),
                peer=peer.hex(),
                direction=direction,
                content=message.content_as_string(),
                timestamp=message.timestamp,
                attachments=files,
                metadata=metadata,
            )
        )
    names = _sideband_names(db)
    return dict(
        format="cixnet-history",
        version=1,
        owner=owner,
        messages=messages,
        names=names,
        blocked=[],
    )


def _meshchat(db, owner):
    _table(db, "lxmf_messages")
    db.row_factory = sqlite3.Row
    rows = []
    size = 0
    for row in db.execute("SELECT * FROM lxmf_messages LIMIT ?", (MAX_MESSAGES + 1,)):
        row = dict(row)
        size += len(json.dumps(row, ensure_ascii=False).encode("utf-8"))
        if len(rows) >= MAX_MESSAGES or size > MAX_BYTES:
            raise ValueError("Selected messages exceed the archive limit")
        rows.append(row)
    names = []
    name_table = db.execute(
        "SELECT type FROM sqlite_master WHERE name='custom_destination_display_names'"
    ).fetchone()
    if name_table is not None and name_table[0] == "table":
        names = [
            dict(row)
            for row in db.execute(
                "SELECT destination_hash,display_name FROM custom_destination_display_names LIMIT ?",
                (MAX_MESSAGES + 1,),
            )
        ]
    archive = convert_meshchatx(
        {"messages": rows, "display_names": names}, owner, MAX_MESSAGES
    )
    for message in archive["messages"]:
        message["metadata"]["source_format"] = "meshchat/sqlite-lxmf-messages"
    return archive


def convert_database(path, owner, source_format):
    """Read a standalone database without journal creation, writes or source execution."""
    if source_format not in ("sideband", "meshchat"):
        raise ValueError("Choose sideband or meshchat as the source format")
    owner = address(owner)
    path = Path(path).resolve(strict=True)
    if path.stat().st_size > 256 * 1024 * 1024:
        raise ValueError("Choose a database smaller than 256 MB")
    wal = Path(str(path) + "-wal")
    if wal.exists() and wal.stat().st_size:
        raise ValueError(
            "Close the source app and checkpoint its database before copying it"
        )
    with path.open("rb") as file:
        if file.read(16) != b"SQLite format 3\x00":
            raise ValueError("Choose a SQLite database")
    db = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)
    deadline = time.monotonic() + 15
    db.set_progress_handler(lambda: int(time.monotonic() > deadline), 10000)
    try:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA query_only=ON")
        archive = (
            _sideband(db, owner)
            if source_format == "sideband"
            else _meshchat(db, owner)
        )
        text = json.dumps(archive, ensure_ascii=False, allow_nan=False)
        if len(text.encode("utf-8")) > MAX_BYTES:
            raise ValueError("Converted archive exceeds 16 MB")
    except (sqlite3.Error, TypeError, AttributeError, KeyError) as error:
        raise ValueError("Unsupported or damaged source database") from error
    finally:
        db.close()
    # Use the same validation and merge rules as the app, only in disposable storage.
    with tempfile.TemporaryDirectory() as directory:
        store = Messaging(Path(directory))
        try:
            result = import_history(store, owner, text)
            data = export_history(store, owner)
        finally:
            store.db.close()
    return data, result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--format", choices=("sideband", "meshchat"), required=True)
    parser.add_argument("--database", type=Path, required=True)
    parser.add_argument(
        "--owner", required=True, help="Reticulum identity hash, not LXMF address"
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        data, result = convert_database(args.database, args.owner, args.format)
        with args.output.open("xb") as output:
            output.write(data)
    except (ValueError, OSError) as error:
        parser.exit(1, f"Migration failed: {error}\n")
    print(f"Converted {result['imported']} messages to {args.output}")


if __name__ == "__main__":
    main()
