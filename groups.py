"""RRC hub sessions and bounded, per-identity room history.

RRC rooms are live conversations, not LXMF store-and-forward mailboxes.
Outgoing messages stay marked unconfirmed until the hub echoes them. Failed
sends are never silently retried: reconnecting cannot prove hub delivery.
"""

import json
import re
import sqlite3
import threading
import time

import RNS

import rrc_protocol as wire


class Groups:
    def __init__(self, profiles, network):
        self.profiles, self.network = profiles, network
        self.lock = threading.RLock()
        self.sessions = {}
        self.db = sqlite3.connect(
            profiles.directory / "groups.sqlite", check_same_thread=False
        )
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS hubs(owner TEXT, address TEXT, name TEXT, rooms TEXT, PRIMARY KEY(owner,address))"
        )
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS events(owner TEXT,hub TEXT,mid TEXT,room TEXT,sender TEXT,nick TEXT,body TEXT,kind INTEGER,received REAL, PRIMARY KEY(owner,hub,mid))"
        )
        if "confirmed" not in {
            row[1] for row in self.db.execute("PRAGMA table_info(events)")
        }:
            self.db.execute("ALTER TABLE events ADD COLUMN confirmed INTEGER DEFAULT 1")
        self.db.execute(
            "CREATE INDEX IF NOT EXISTS event_room_age ON events(owner,hub,room,received)"
        )
        self.db.commit()

    def _profile(self, owner):
        return self.profiles.get(owner)

    def status(self, owner, hub=None, room=None):
        self._profile(owner)
        with self.lock:
            hubs = []
            for address, name, rooms in self.db.execute(
                "SELECT address,name,rooms FROM hubs WHERE owner=? ORDER BY name",
                (owner,),
            ):
                session = self.sessions.get((owner, address))
                hubs.append(
                    {
                        "address": address,
                        "name": name,
                        "rooms": json.loads(rooms),
                        "phase": session.phase if session else "disconnected",
                        "error": session.error if session else None,
                        "joined": sorted(session.joined) if session else [],
                    }
                )
            messages = []
            if hub:
                rows = self.db.execute(
                    "SELECT mid,room,sender,nick,body,kind,received,confirmed FROM events WHERE owner=? AND hub=? AND room IN (?, '*') ORDER BY received DESC LIMIT 200",
                    (owner, hub, room or "*"),
                )
                messages = [
                    dict(
                        zip(
                            (
                                "id",
                                "room",
                                "sender",
                                "nick",
                                "body",
                                "kind",
                                "received",
                                "confirmed",
                            ),
                            row,
                        )
                    )
                    for row in rows
                ][::-1]
            return {"hubs": hubs, "messages": messages}

    def connect(self, owner, address, name=None):
        profile = self._profile(owner)
        if not isinstance(address, str) or not re.fullmatch("[0-9a-f]{32}", address):
            raise ValueError("Enter a 32-character RRC hub destination")
        with self.lock:
            count = self.db.execute(
                "SELECT count(*) FROM hubs WHERE owner=?", (owner,)
            ).fetchone()[0]
            exists = self.db.execute(
                "SELECT 1 FROM hubs WHERE owner=? AND address=?", (owner, address)
            ).fetchone()
            if not exists and count >= 16:
                raise ValueError("At most 16 hubs can be saved per identity")
            name = (
                name.strip()[:128]
                if isinstance(name, str) and name.strip()
                else address[:8]
            )
            self.db.execute(
                "INSERT OR IGNORE INTO hubs VALUES(?,?,?,?)",
                (owner, address, name, "[]"),
            )
            self.db.commit()
            key = (owner, address)
            previous = self.sessions.get(key)
            if previous and previous.phase not in ("disconnected", "failed"):
                return self.status(owner)
            if self.network.phase != "running":
                raise ValueError("Start Reticulum before connecting to a group hub")
            identity = RNS.Identity.from_file(
                str(self.profiles.directory / (owner + ".identity"))
            )
            session = Session(
                self,
                owner,
                address,
                identity,
                profile.get("display_name") or profile["nickname"],
            )
            self.sessions[key] = session
            threading.Thread(target=session.connect, daemon=True).start()
            return self.status(owner)

    def action(self, owner, address, action, room=None, text=None):
        self._profile(owner)
        with self.lock:
            session = self.sessions.get((owner, address))
            if action == "disconnect":
                if session:
                    session.close()
                return self.status(owner)
            if not session or session.phase != "connected":
                raise ValueError("Connect to this hub first")
            room = wire.room_name(room)
            saved = json.loads(
                self.db.execute(
                    "SELECT rooms FROM hubs WHERE owner=? AND address=?",
                    (owner, address),
                ).fetchone()[0]
            )
            if action == "join":
                if room not in saved and len(saved) >= 32:
                    raise ValueError("At most 32 rooms can be saved per hub")
                session.send(wire.JOIN, room)
                if room not in saved:
                    saved.append(room)
            elif action == "part":
                session.send(wire.PART, room)
                saved = [r for r in saved if r != room]
            elif action == "send":
                if room not in session.joined:
                    raise ValueError("Wait for the hub to confirm joining this room")
                if (
                    not isinstance(text, str)
                    or not text.strip()
                    or len(text.encode("utf-8")) > 350
                ):
                    raise ValueError("Messages must contain 1–350 UTF-8 bytes")
                event = session.send(wire.MSG, room, text)
                self.record(session, event, pending=True)
            else:
                raise ValueError("Unknown group action")
            self.db.execute(
                "UPDATE hubs SET rooms=? WHERE owner=? AND address=?",
                (json.dumps(saved), owner, address),
            )
            self.db.commit()
            return self.status(owner, address, room)

    def record(self, session, event, pending=False):
        body = event.get(6)
        if not isinstance(body, str):
            return
        room = event.get(5) or "*"
        if room != "*" and room not in session.joined:
            return
        nick = event.get(7)
        nick = nick[:128] if isinstance(nick, str) else ""
        with self.lock:
            self.db.execute(
                "INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    session.owner,
                    session.address,
                    event[2].hex(),
                    room,
                    event[4].hex(),
                    nick,
                    body[:4096],
                    event[1],
                    time.time(),
                    int(not pending),
                ),
            )
            if not pending:
                self.db.execute(
                    "UPDATE events SET confirmed=1 WHERE owner=? AND hub=? AND mid=?",
                    (session.owner, session.address, event[2].hex()),
                )
            # A busy room cannot make memory or disk history grow indefinitely.
            self.db.execute(
                "DELETE FROM events WHERE owner=? AND rowid NOT IN (SELECT rowid FROM events WHERE owner=? ORDER BY received DESC LIMIT 10000)",
                (session.owner, session.owner),
            )
            self.db.commit()


class Session:
    def __init__(self, manager, owner, address, identity, nick):
        self.manager, self.owner, self.address = manager, owner, address
        self.identity, self.nick = identity, nick
        self.phase, self.error, self.link = "finding_path", None, None
        self.joined = set()
        self.pending_joins, self.pending_parts = set(), set()
        self.cancel = threading.Event()
        self.hub_identity = None

    def connect(self):
        try:
            destination_hash = bytes.fromhex(self.address)
            if not RNS.Transport.has_path(destination_hash):
                RNS.Transport.request_path(destination_hash)
            deadline = time.monotonic() + 30
            while not RNS.Transport.has_path(destination_hash):
                if self.cancel.wait(0.2):
                    return
                if time.monotonic() > deadline:
                    raise ValueError("No route to this hub")
            self.hub_identity = RNS.Identity.recall(destination_hash)
            if self.hub_identity is None:
                raise ValueError("Hub identity is not known yet")
            dest = RNS.Destination(
                self.hub_identity,
                RNS.Destination.OUT,
                RNS.Destination.SINGLE,
                "rrc",
                "hub",
            )
            if dest.hash != destination_hash:
                raise ValueError("This destination is not an RRC hub")
            if self.cancel.is_set():
                return
            self.phase = "connecting"
            link = RNS.Link(
                dest, established_callback=self.established, closed_callback=self.closed
            )
            link.set_packet_callback(self.receive)
            link.set_resource_strategy(RNS.Link.ACCEPT_NONE)
            self.link = link
            if self.cancel.is_set():
                link.teardown()
                return
            deadline = time.monotonic() + 45
            while self.phase not in ("connected", "failed", "disconnected"):
                if self.cancel.wait(0.2):
                    return
                if time.monotonic() > deadline:
                    raise ValueError("Hub did not finish connecting")
        except Exception as error:
            with self.manager.lock:
                if not self.cancel.is_set():
                    self.error, self.phase = str(error), "failed"
                if self.link:
                    self.link.teardown()

    def established(self, link):
        with self.manager.lock:
            if self.cancel.is_set():
                link.teardown()
                return
            self.link = link
            link.set_packet_callback(self.receive)
            link.identify(self.identity)
            self.phase = "handshaking"
            self.send(wire.HELLO, body={0: "ciXnet", 1: "0.1.7", 2: []})

    def send(self, kind, room=None, body=None):
        event = wire.envelope(kind, self.identity.hash, room, body, self.nick)
        data = wire.encode(event, self.link.MDU)
        if kind == wire.JOIN:
            self.pending_joins.add(room)
        elif kind == wire.PART:
            self.pending_parts.add(room)
        if RNS.Packet(self.link, data).send() is False:
            raise ValueError("Hub send failed")
        return event

    def receive(self, data, packet):
        try:
            event = wire.decode(data)
            kind, sender, room = event[1], event[4], event.get(5)
            with self.manager.lock:
                if self.cancel.is_set():
                    return
                if kind == wire.PING:
                    self.send(wire.PONG, body=event.get(6))
                elif (
                    kind == wire.WELCOME
                    and sender == self.hub_identity.hash
                    and self.phase == "handshaking"
                ):
                    self.phase = "connected"
                    rooms = json.loads(
                        self.manager.db.execute(
                            "SELECT rooms FROM hubs WHERE owner=? AND address=?",
                            (self.owner, self.address),
                        ).fetchone()[0]
                    )
                    for saved in rooms:
                        self.send(wire.JOIN, saved)
                elif (
                    kind in (wire.JOINED, wire.PARTED)
                    and sender == self.hub_identity.hash
                    and room
                ):
                    # JOINED can also announce another member. Only a reply to
                    # our pending join confirms our own membership.
                    members = event.get(6)
                    if kind == wire.JOINED and room in self.pending_joins:
                        self.pending_joins.discard(room)
                        self.joined.add(room)
                    elif kind == wire.PARTED and (
                        room in self.pending_parts
                        or members == self.identity.hash
                        or isinstance(members, list)
                        and self.identity.hash in members
                    ):
                        self.pending_parts.discard(room)
                        self.joined.discard(room)
                elif (
                    kind in (wire.MSG, wire.NOTICE, wire.ACTION)
                    and self.phase == "connected"
                ):
                    self.manager.record(self, event)
                elif kind == wire.ERROR and isinstance(event.get(6), str):
                    self.error = event[6][:1024]
        except Exception as error:
            # Network input must never unwind Reticulum's receive callback.
            RNS.log("Ignored RRC packet: " + str(error), RNS.LOG_DEBUG)

    def closed(self, link):
        with self.manager.lock:
            if self.phase != "failed":
                self.phase = "disconnected"
            self.joined.clear()

    def close(self):
        self.cancel.set()
        self.phase = "disconnected"
        if self.link:
            self.link.teardown()
        self.joined.clear()
