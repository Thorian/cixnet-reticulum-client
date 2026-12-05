"""Saved conversation pins, forwarding and standard LXMF reactions."""

import json
import math

import LXMF

import reaction_fields
from history_archive import address


class ConversationTools:
    def __init__(self, messaging):
        self.app = messaging
        messaging.db.execute(
            "CREATE TABLE IF NOT EXISTS pinned_contacts "
            "(owner TEXT, peer TEXT, PRIMARY KEY(owner,peer))"
        )

    def pins(self, owner):
        with self.app.lock:
            return [
                row[0]
                for row in self.app.db.execute(
                    "SELECT peer FROM pinned_contacts WHERE owner=? ORDER BY peer",
                    (owner,),
                )
            ]

    def pin(self, owner, peer, pinned):
        peer = address(peer)
        if type(pinned) is not bool:
            raise ValueError("Pinned must be true or false")
        with self.app.lock, self.app.db:
            if pinned:
                count = self.app.db.execute(
                    "SELECT count(*) FROM pinned_contacts WHERE owner=?", (owner,)
                ).fetchone()[0]
                if count >= 100 and peer not in self.pins(owner):
                    raise ValueError("You can pin up to 100 conversations")
                self.app.db.execute(
                    "INSERT OR IGNORE INTO pinned_contacts VALUES (?,?)", (owner, peer)
                )
            else:
                self.app.db.execute(
                    "DELETE FROM pinned_contacts WHERE owner=? AND peer=?",
                    (owner, peer),
                )
        return {"pinned": self.pins(owner)}

    def forward(self, owner, ident, peer):
        peer = address(peer)
        if not isinstance(ident, str) or not 1 <= len(ident) <= 128:
            raise ValueError("Choose a saved message to forward")
        with self.app.lock:
            row = self.app.db.execute(
                "SELECT content FROM messages WHERE owner=? AND id=? AND direction IN ('in','out')",
                (owner, ident),
            ).fetchone()
            if row is None:
                raise ValueError("Message is no longer available")
            files = [
                dict(name=name, data=data, image=bool(image), audio=audio)
                for name, data, image, audio in self.app.db.execute(
                    "SELECT name,data,image,audio FROM attachments WHERE owner=? AND message=? ORDER BY position",
                    (owner, ident),
                )
            ]
        # Forward content as a new message, never copy another sender's signature or delivery metadata.
        return self.app.send(owner, peer, row[0], files)

    def target(self, owner, peer, ident):
        if not isinstance(ident, str) or not 1 <= len(ident) <= 128:
            raise ValueError("Choose a saved message")
        row = self.app.db.execute(
            "SELECT direction FROM messages WHERE owner=? AND peer=? AND id=? AND direction IN ('in','out')",
            (owner, peer, ident),
        ).fetchone()
        if row is None:
            raise ValueError("Message is not in this conversation")
        if row[0] == "in":
            try:
                target = bytes.fromhex(ident)
                if len(target) == 32:
                    return target
            except ValueError:
                pass
        else:
            sent = self.app.db.execute(
                "SELECT wire_hash FROM sent_messages WHERE owner=? AND id=?",
                (owner, ident),
            ).fetchone()
            if sent:
                return bytes.fromhex(sent[0])
        raise ValueError("Wait until the original message is prepared")

    def react(self, owner, peer, ident, content):
        peer = address(peer)
        if peer in self.app.blocked_contacts(owner):
            raise ValueError("Unblock this contact before sending")
        if not isinstance(content, str):
            raise ValueError("Choose a reaction")
        with self.app.lock:
            fields = {
                LXMF.FIELD_REACTION: {
                    LXMF.REACTION_TO: self.target(owner, peer, ident),
                    LXMF.REACTION_CONTENT: content.encode("utf-8"),
                }
            }
            if reaction_fields.decode(fields) is None:
                raise ValueError("Reaction must contain at most 32 UTF-8 bytes")
            return self.app.outbox.enqueue(
                owner, peer, "", [], extra_fields=fields, system=True
            )

    def record_reaction(self, owner, peer, author, fields, timestamp, wire_hash):
        reaction = reaction_fields.decode(fields)
        if reaction is None:
            return False
        if type(timestamp) not in (int, float) or not math.isfinite(timestamp):
            return True
        target, content = reaction
        row = self.app.db.execute(
            "SELECT m.id FROM messages m LEFT JOIN sent_messages s ON s.owner=m.owner AND s.id=m.id "
            "WHERE m.owner=? AND m.peer=? AND m.direction IN ('in','out') AND (m.id=? OR s.wire_hash=?) LIMIT 1",
            (owner, peer, target, target),
        ).fetchone()
        if row is None:
            return True
        ident = row[0]
        saved = self.app.db.execute(
            "SELECT metadata FROM message_metadata WHERE owner=? AND message=?",
            (owner, ident),
        ).fetchone()
        metadata = json.loads(saved[0]) if saved else {}
        reactions = metadata.get("reactions", {})
        if not isinstance(reactions, dict):
            reactions = {}
        # Only the signed sender can replace their own reaction. Keep ordering stable on replay.
        reactions = {
            key: value
            for key, value in reactions.items()
            if key in ("self", peer) and isinstance(value, dict)
        }
        previous = reactions.get(author, {})
        previous_time = previous.get("timestamp", 0)
        if type(previous_time) not in (int, float) or not math.isfinite(previous_time):
            previous_time = 0
        if (timestamp, wire_hash) <= (previous_time, str(previous.get("id", ""))):
            return True
        reactions[author] = {
            "content": content,
            "timestamp": timestamp,
            "id": wire_hash,
        }
        metadata["reactions"] = reactions
        self.app.db.execute(
            "INSERT OR REPLACE INTO message_metadata VALUES (?,?,?)",
            (owner, ident, json.dumps(metadata)),
        )
        return True
