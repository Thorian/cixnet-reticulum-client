"""Portable per-identity backups, with validated merge and rollback on failure."""

import base64
import json
import os
import re
import sqlite3
import tempfile
from contextlib import ExitStack
from pathlib import Path

import RNS

from history_archive import MAX_BYTES, address, export_history, import_history
from messaging import Messaging
from profiles import ProfileStore

FORMAT = "cixnet-profile"


def export_profile(app, owner):
    """Collect private keys and durable user data, excluding runtime credentials."""
    with app.profiles.lock, app.messaging.lock, app.browser.lock, app.web.lock:
        profile = app.profiles.get(owner)
        archive = dict(
            format=FORMAT,
            version=1,
            profile=profile,
            private_key=base64.b64encode(app.profiles.export(owner)).decode("ascii"),
            history=json.loads(export_history(app.messaging, owner)),
            drafts=app.messaging.db.execute(
                "SELECT target,content FROM text_drafts WHERE owner=?", (owner,)
            ).fetchall(),
            settings=app.profiles.read()["settings"],
            dns=app.web.servers(owner)["saved"],
            bookmarks=app.browser.bookmarks(owner),
            identification={
                table: app.browser.db.execute(
                    f"SELECT {column},identify FROM {table} WHERE owner=?", (owner,)
                ).fetchall()
                for table, column in (
                    ("node_identity", "node"),
                    ("page_identity", "url"),
                )
            },
        )
    data = json.dumps(archive, ensure_ascii=False, allow_nan=False).encode("utf-8")
    if len(data) > MAX_BYTES:
        raise ValueError("Profile backup exceeds 16 MB")
    return data


def _validate(app, text):
    if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError("Choose a profile backup smaller than 16 MB")
    archive = json.loads(text)
    if (
        not isinstance(archive, dict)
        or archive.get("format") != FORMAT
        or archive.get("version") != 1
    ):
        raise ValueError("Unsupported profile backup")
    profile = archive.get("profile")
    if not isinstance(profile, dict):
        raise ValueError("Invalid backed-up profile")
    owner = address(profile.get("id"))
    try:
        key = base64.b64decode(archive.get("private_key", ""), validate=True)
    except (ValueError, TypeError):
        raise ValueError("Invalid backed-up identity key") from None
    identity = RNS.Identity(create_keys=False)
    if (
        len(key) != 64
        or not identity.load_private_key(key)
        or identity.hash.hex() != owner
    ):
        raise ValueError("Backup key does not match its identity")
    profile, settings, history, validated_drafts = _stage_profile(
        archive, owner, key, profile
    )
    bookmarks, dns, identification = _browser_settings(app, archive)
    return (
        owner,
        key,
        profile,
        settings,
        history,
        bookmarks,
        dns,
        identification,
        validated_drafts,
    )


def _stage_profile(archive, owner, key, profile):
    """Run the normal profile and message validators in a temporary store."""
    with tempfile.TemporaryDirectory() as directory:
        profiles = ProfileStore(directory)
        profiles.create(profile.get("nickname"), key)
        profile = profiles.update(owner, profile)
        settings = archive.get("settings")
        if not isinstance(settings, dict):
            raise ValueError("Invalid backed-up settings")
        profiles.save_settings(settings)
        settings = profiles.read()["settings"]
        messages = Messaging(Path(directory))
        try:
            drafts = archive.get("drafts", [])
            if not isinstance(drafts, list) or len(drafts) > 10000:
                raise ValueError("Invalid backed-up drafts")
            validated_drafts = []
            for draft in drafts:
                if not isinstance(draft, list) or len(draft) != 2:
                    raise ValueError("Invalid backed-up draft")
                validated_drafts.append(messages.drafts.validate(owner, *draft))
            history = json.dumps(archive.get("history"), ensure_ascii=False)
            import_history(messages, owner, history)
            history = export_history(messages, owner).decode("utf-8")
        finally:
            messages.db.close()
    return profile, settings, history, validated_drafts


def _browser_settings(app, archive):
    bookmarks = archive.get("bookmarks", [])
    dns = archive.get("dns", [])
    identification = archive.get("identification", {})
    if (
        not isinstance(bookmarks, list)
        or len(bookmarks) > 200
        or not isinstance(dns, list)
        or len(dns) > 32
    ):
        raise ValueError("Invalid bookmark or DNS list")
    for bookmark in bookmarks:
        if (
            not isinstance(bookmark, dict)
            or not isinstance(bookmark.get("name"), str)
            or not 1 <= len(bookmark["name"]) <= 100
        ):
            raise ValueError("Invalid bookmark")
        app.browser._validate_url(bookmark.get("url"))
    for server in dns:
        if (
            not isinstance(server, dict)
            or not isinstance(server.get("suffix"), str)
            or not re.fullmatch(r"[a-z][a-z0-9-]{0,31}", server["suffix"])
        ):
            raise ValueError("Invalid DNS suffix")
        address(server.get("address"))
    if not isinstance(identification, dict):
        raise ValueError("Invalid identification choices")
    for table in ("node_identity", "page_identity"):
        choices = identification.get(table, [])
        if not isinstance(choices, list) or len(choices) > 10000:
            raise ValueError("Too many identification choices")
        for choice in choices:
            if (
                not isinstance(choice, list)
                or len(choice) != 2
                or type(choice[1]) is not int
                or choice[1] not in (0, 1)
            ):
                raise ValueError("Invalid identification choice")
            target = choice[0]
            if table == "page_identity":
                app.browser._validate_url(target)
            elif isinstance(target, str) and target.startswith("nomadpl://"):
                address(target.removeprefix("nomadpl://"))
            else:
                address(target)
    return bookmarks, dns, identification


def restore_profile(app, text, restore_settings=False):
    """Merge history and bookmarks, restore profile, optionally restore device preferences."""
    if type(restore_settings) is not bool:
        raise ValueError("Restore settings must be true or false")
    owner, key, profile, settings, history, bookmarks, dns, identification, drafts = (
        _validate(app, text)
    )
    app.protection.require_unlocked(owner)
    with (
        app.profiles.lock,
        app.messaging.lock,
        app.browser.lock,
        app.web.lock,
        ExitStack() as stack,
    ):
        original = app.profiles.read()
        existing = any(p["id"] == owner for p in original["profiles"])
        key_path = app.profiles.directory / f"{owner}.identity"
        original_key = key_path.read_bytes() if key_path.exists() else None
        databases = (app.messaging.db, app.browser.db, app.web.db)
        snapshots = []
        for database in databases:
            snapshot = sqlite3.connect(":memory:")
            stack.callback(snapshot.close)
            database.backup(snapshot)
            snapshots.append(snapshot)
        try:
            if not existing:
                app.profiles.create(profile["nickname"], key)
            if existing and original_key != key:
                temporary_key = key_path.with_suffix(".restore.tmp")
                try:
                    temporary_key.write_bytes(key)
                    os.chmod(temporary_key, 0o600)
                    temporary_key.replace(key_path)
                finally:
                    temporary_key.unlink(missing_ok=True)
            profile = app.profiles.update(owner, profile)
            result = import_history(app.messaging, owner, history)
            with app.messaging.db:
                app.messaging.db.executemany(
                    "INSERT OR IGNORE INTO text_drafts VALUES(?,?,?)",
                    [(owner, target, content) for target, content in drafts],
                )
            with app.browser.db:
                for bookmark in bookmarks:
                    app.browser.db.execute(
                        "INSERT OR IGNORE INTO bookmarks VALUES (?,?,?)",
                        (owner, bookmark["url"], bookmark["name"]),
                    )
                if (
                    app.browser.db.execute(
                        "SELECT count(*) FROM bookmarks WHERE owner=?", (owner,)
                    ).fetchone()[0]
                    > 200
                ):
                    raise ValueError("Merged bookmarks exceed the 200 bookmark limit")
                for table, column in (
                    ("node_identity", "node"),
                    ("page_identity", "url"),
                ):
                    app.browser.db.executemany(
                        f"INSERT OR IGNORE INTO {table} (owner,{column},identify) VALUES (?,?,?)",
                        [
                            (owner, target, identify)
                            for target, identify in identification.get(table, [])
                        ],
                    )
            if restore_settings:
                app.profiles.save_settings(settings)
                with app.web.db:
                    app.web.db.execute("DELETE FROM device_servers")
                    app.web.db.executemany(
                        "INSERT INTO device_servers VALUES (?,?)",
                        [(s["suffix"], s["address"]) for s in dns],
                    )
        except Exception:
            for database in databases:
                database.rollback()
            for snapshot, database in zip(snapshots, databases):
                snapshot.backup(database)
            app.profiles._save(original)
            if original_key is None:
                key_path.unlink(missing_ok=True)
            else:
                key_path.write_bytes(original_key)
            app.messaging.peer_names = dict(
                app.messaging.db.execute("SELECT peer,name FROM peer_names")
            )
            raise
    return {"profile": profile, **result, "restart_required": restore_settings}
