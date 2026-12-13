"""Bounded public service directory; stored timestamps retain their original age."""

import json
import logging
import re
import sqlite3
import time
from contextlib import closing

RETENTION_SECONDS = 48 * 60 * 60

KINDS = {"node", "nomadpl", "lxmf", "dns", "group"}


class DiscoveryStore:
    def __init__(self, directory, limit=10000):
        directory.mkdir(parents=True, exist_ok=True)
        self.limit = limit
        self.path = directory / "discovered.sqlite"
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute(
                "CREATE TABLE IF NOT EXISTS services(address TEXT PRIMARY KEY, received REAL, entry TEXT)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS services_age ON services(received)")
            db.commit()

    def load(self):
        entries = {}
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute(
                "DELETE FROM services WHERE received < ?",
                (time.time() - RETENTION_SECONDS,),
            )
            rows = db.execute(
                "SELECT address,entry FROM services ORDER BY received DESC LIMIT ?",
                (self.limit,),
            ).fetchall()[::-1]
        for address, raw in rows:
            try:
                entry = json.loads(raw)
                if (
                    entry.get("kind") in KINDS
                    and re.fullmatch("[0-9a-f]{32}", address)
                    and entry.get("address") == address
                    and isinstance(entry.get("received"), (float, int))
                ):
                    entries[address] = entry
            except (ValueError, TypeError, AttributeError):
                logging.warning("Skipped malformed saved discovery entry")
        return entries

    def remember(self, entry):
        if entry["kind"] not in KINDS:
            return
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute(
                "DELETE FROM services WHERE received < ?",
                (time.time() - RETENTION_SECONDS,),
            )
            db.execute(
                "INSERT OR REPLACE INTO services VALUES(?,?,?)",
                (entry["address"], entry["received"], json.dumps(entry)),
            )
            excess = (
                db.execute("SELECT COUNT(*) FROM services").fetchone()[0] - self.limit
            )
            if excess > 0:
                db.execute(
                    "DELETE FROM services WHERE address IN (SELECT address FROM services ORDER BY received LIMIT ?)",
                    (excess,),
                )
