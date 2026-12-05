"""Local chat appearance, notification preferences and read positions."""

import math
import time

from history_archive import address

COLORS = (
    "sage",
    "mint",
    "teal",
    "sky",
    "blue",
    "lavender",
    "lilac",
    "rose",
    "peach",
    "sand",
    "lemon",
    "olive",
)


class ChatPreferences:
    def __init__(self, messaging):
        self.app = messaging
        db = messaging.db
        existing = db.execute(
            "SELECT 1 FROM sqlite_master WHERE name='chat_preferences'"
        ).fetchone()
        db.execute(
            "CREATE TABLE IF NOT EXISTS chat_preferences (owner TEXT, peer TEXT, muted_until REAL DEFAULT 0, color TEXT DEFAULT '', read_seq INTEGER DEFAULT 0, PRIMARY KEY(owner,peer))"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS chat_arrivals (seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, message TEXT, UNIQUE(owner,message))"
        )
        if not existing:
            # Existing history starts read; only later arrivals contribute unread badges.
            db.execute(
                "INSERT OR IGNORE INTO chat_arrivals(owner,message) SELECT owner,id FROM messages WHERE direction='in' ORDER BY rowid"
            )
            db.execute(
                "INSERT INTO chat_preferences(owner,peer,read_seq) SELECT m.owner,m.peer,max(a.seq) FROM messages m JOIN chat_arrivals a ON a.owner=m.owner AND a.message=m.id GROUP BY m.owner,m.peer"
            )

    def all(self, owner):
        with self.app.lock:
            result = {
                peer: dict(
                    muted_until=muted,
                    color=color,
                    read_seq=read,
                    unread=0,
                    latest_unread=None,
                )
                for peer, muted, color, read in self.app.db.execute(
                    "SELECT peer,muted_until,color,read_seq FROM chat_preferences WHERE owner=?",
                    (owner,),
                )
            }
            # SQLite takes the bare message column from the row with max(seq).
            for peer, count, message, _latest in self.app.db.execute(
                "SELECT m.peer,count(*),a.message,max(a.seq) FROM messages m "
                "JOIN chat_arrivals a ON a.owner=m.owner AND a.message=m.id "
                "LEFT JOIN chat_preferences p ON p.owner=m.owner AND p.peer=m.peer "
                "WHERE m.owner=? AND m.direction='in' AND a.seq>coalesce(p.read_seq,0) GROUP BY m.peer",
                (owner,),
            ):
                item = result.setdefault(
                    peer, dict(muted_until=0, color="", read_seq=0)
                )
                item.update(unread=count, latest_unread=message)
            return result

    def muted(self, owner, peer):
        with self.app.lock:
            row = self.app.db.execute(
                "SELECT muted_until FROM chat_preferences WHERE owner=? AND peer=?",
                (owner, peer),
            ).fetchone()
        return bool(row and (row[0] == -1 or row[0] > time.time()))

    def update(self, owner, peer, changes):
        peer = address(peer)
        values = {}
        if "color" in changes:
            color = changes["color"]
            if not isinstance(color, str) or color not in ("", *COLORS):
                raise ValueError("Choose a chat color")
            values["color"] = color
        if "muted_until" in changes:
            until = changes["muted_until"]
            if (
                type(until) not in (int, float)
                or not math.isfinite(until)
                or (
                    until not in (0, -1)
                    and not time.time() <= until <= time.time() + 93660
                )
            ):
                raise ValueError("Choose a mute duration")
            values["muted_until"] = until
        if not values:
            raise ValueError("Choose a chat setting")
        with self.app.lock, self.app.db:
            self.app.db.execute(
                "INSERT OR IGNORE INTO chat_preferences(owner,peer) VALUES (?,?)",
                (owner, peer),
            )
            for column, value in values.items():
                self.app.db.execute(
                    f"UPDATE chat_preferences SET {column}=? WHERE owner=? AND peer=?",
                    (value, owner, peer),
                )
        return self.all(owner)

    def read(self, owner, peer, ident):
        peer = address(peer)
        if not isinstance(ident, str):
            raise ValueError("Choose a received message")
        with self.app.lock, self.app.db:
            row = self.app.db.execute(
                "SELECT a.seq FROM chat_arrivals a JOIN messages m ON m.owner=a.owner AND m.id=a.message WHERE m.owner=? AND m.peer=? AND m.id=? AND m.direction='in'",
                (owner, peer, ident),
            ).fetchone()
            if row is None:
                raise ValueError("Received message not found")
            self.app.db.execute(
                "INSERT OR IGNORE INTO chat_preferences(owner,peer) VALUES (?,?)",
                (owner, peer),
            )
            self.app.db.execute(
                "UPDATE chat_preferences SET read_seq=max(read_seq,?) WHERE owner=? AND peer=?",
                (row[0], owner, peer),
            )
        return self.all(owner)
