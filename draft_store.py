"""Unsent text stored alongside the owning identity's message history."""

import json
import re

MAX_DRAFT_BYTES = 64 * 1024


class DraftStore:
    def __init__(self, messaging):
        self.app = messaging
        messaging.db.execute(
            "CREATE TABLE IF NOT EXISTS text_drafts "
            "(owner TEXT, target TEXT, content TEXT, PRIMARY KEY(owner,target))"
        )
        messaging.db.commit()

    def target(self, owner, key):
        try:
            parts = json.loads(key)
        except (TypeError, ValueError):
            raise ValueError("Invalid draft conversation") from None
        if (
            not isinstance(parts, list)
            or len(parts) not in (2, 3)
            or parts[0] != owner
            or not isinstance(parts[1], str)
            or not re.fullmatch(r"[a-f0-9]{32}", parts[1])
            or (
                len(parts) == 3
                and (not isinstance(parts[2], str) or not 1 <= len(parts[2]) <= 128)
            )
        ):
            raise ValueError("Invalid draft conversation")
        return json.dumps(parts, separators=(",", ":"))

    def get(self, owner, key):
        target = self.target(owner, key)
        with self.app.lock:
            row = self.app.db.execute(
                "SELECT content FROM text_drafts WHERE owner=? AND target=?",
                (owner, target),
            ).fetchone()
        return row[0] if row else ""

    def validate(self, owner, key, text):
        target = self.target(owner, key)
        if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_DRAFT_BYTES:
            raise ValueError("Draft must be text of at most 64 KiB")
        return target, text

    def save(self, owner, key, text):
        target, text = self.validate(owner, key, text)
        with self.app.lock:
            if text:
                self.app.db.execute(
                    "INSERT OR REPLACE INTO text_drafts VALUES(?,?,?)",
                    (owner, target, text),
                )
            else:
                self.app.db.execute(
                    "DELETE FROM text_drafts WHERE owner=? AND target=?",
                    (owner, target),
                )
            self.app.db.commit()
