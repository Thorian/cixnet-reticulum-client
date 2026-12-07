"""Bounded discovery changes for independently polling clients."""

from collections import deque
from uuid import uuid4


class DiscoveryUpdates:
    def __init__(self, limit=2048):
        self.epoch = uuid4().hex
        self.revision = 0
        self.journal = deque(maxlen=limit)

    def changed(self, address):
        self.revision += 1
        self.journal.append((self.revision, address))

    def snapshot(self, entries, cursor=None):
        valid = (
            isinstance(cursor, dict)
            and cursor.get("epoch") == self.epoch
            and type(cursor.get("revision")) is int
            and 0 <= cursor["revision"] <= self.revision
            and cursor["revision"] >= (self.journal[0][0] - 1 if self.journal else 0)
        )
        addresses = (
            {
                address
                for revision, address in self.journal
                if revision > cursor["revision"]
            }
            if valid
            else set(entries)
        )
        return {
            "cursor": {"epoch": self.epoch, "revision": self.revision},
            "reset": not valid,
            "updated": [
                entries[address] for address in addresses if address in entries
            ],
            "removed": [address for address in addresses if address not in entries],
        }
