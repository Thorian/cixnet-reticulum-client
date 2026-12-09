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
from collections import deque

import RNS

import rrc_protocol as wire
from group_history import compact_echo_pairs, confirm_echo, message_kind
from link_timing import connection_timeout
from rrc_features import member_list, message_text, outgoing, welcome
from updates import installed_version


class Groups:
    def __init__(self, profiles, network):
        self.profiles, self.network = profiles, network
        self.lock = threading.RLock()
        self.sessions = {}
        self.stop_event = threading.Event()
        self.retry = {}
        self.db = sqlite3.connect(
            profiles.directory / "groups.sqlite", check_same_thread=False
        )
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.create_function("rrc_message_kind", 2, message_kind, deterministic=True)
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
        if "autoconnect" not in {
            row[1] for row in self.db.execute("PRAGMA table_info(hubs)")
        }:
            self.db.execute("ALTER TABLE hubs ADD COLUMN autoconnect INTEGER DEFAULT 1")
        # Compact notices left by earlier versions, keeping their newest timestamp.
        self.db.execute("""DELETE FROM events WHERE rowid IN (
            SELECT rowid FROM (
                SELECT rowid, ROW_NUMBER() OVER (
                    PARTITION BY owner,hub,room,sender,body ORDER BY received DESC,rowid DESC
                ) AS occurrence FROM events WHERE kind=21
            ) WHERE occurrence>1
        )""")
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS group_migrations(name TEXT PRIMARY KEY)"
        )
        if not self.db.execute(
            "SELECT 1 FROM group_migrations WHERE name='rewritten_echoes'"
        ).fetchone():
            compact_echo_pairs(self.db)
            self.db.execute("INSERT INTO group_migrations VALUES('rewritten_echoes')")
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS room_reads(owner TEXT,hub TEXT,room TEXT,last_event INTEGER,PRIMARY KEY(owner,hub,room))"
        )
        self.db.commit()
        from group_catalog import RoomCatalog

        self.catalog = RoomCatalog(self)

    def start(self):
        """Restore saved links, backing off to five minutes after repeated failures."""
        self.worker = threading.Thread(target=self._maintain, daemon=True)
        self.worker.start()

    def close(self):
        self.stop_event.set()
        with self.lock:
            for session in self.sessions.values():
                session.close()
        if getattr(self, "worker", None):
            self.worker.join(timeout=2)

    def _maintain(self):
        while not self.stop_event.is_set():
            self.reconnect_saved()
            with self.lock:
                for session in self.sessions.values():
                    if (
                        session.room_list_loaded
                        and session.list_updated > session.list_saved
                        and time.monotonic() - session.list_updated >= 3
                    ):
                        self.catalog.save(session)
            self.stop_event.wait(5)

    def reconnect_saved(self):
        if self.network.phase != "running":
            return
        with self.lock:
            rows = list(
                self.db.execute(
                    "SELECT owner,address,name FROM hubs WHERE autoconnect=1"
                )
            )
            now = time.monotonic()
            for owner, address, name in rows:
                key = (owner, address)
                session = self.sessions.get(key)
                if session and session.phase == "connected":
                    self.retry.pop(key, None)
                    continue
                if session and session.phase not in ("disconnected", "failed"):
                    continue
                deadline, attempts = self.retry.get(key, (0, 0))
                if now < deadline:
                    continue
                self.retry[key] = (
                    now + min(300, 15 * 2 ** min(attempts, 5)),
                    attempts + 1,
                )
                try:
                    self.connect(owner, address, name)
                except Exception as error:
                    RNS.log("Group reconnect failed: " + str(error), RNS.LOG_DEBUG)

    def _profile(self, owner):
        return self.profiles.get(owner)

    def status(self, owner, hub=None, room=None, *, directory=True, read=False):
        self._profile(owner)
        with self.lock:
            cached = (
                {item["address"]: item for item in self.catalog.entries(owner)}
                if directory
                else {}
            )
            if read and hub and room:
                # A row watermark also handles messages with equal timestamps.
                changed = self.db.execute(
                    "INSERT INTO room_reads VALUES(?,?,?,COALESCE((SELECT MAX(rowid) FROM events WHERE owner=? AND hub=? AND room=?),0)) ON CONFLICT(owner,hub,room) DO UPDATE SET last_event=excluded.last_event WHERE excluded.last_event>room_reads.last_event",
                    (owner, hub, room, owner, hub, room),
                ).rowcount
                if changed:
                    self.db.commit()
            unread, activity = {}, {}
            for address, channel, count, latest in self.db.execute(
                "SELECT e.hub,e.room,SUM(CASE WHEN e.sender<>? AND e.rowid>COALESCE(r.last_event,0) THEN 1 ELSE 0 END),MAX(e.received) FROM events e LEFT JOIN room_reads r ON r.owner=e.owner AND r.hub=e.hub AND r.room=e.room WHERE e.owner=? AND rrc_message_kind(e.kind,e.body) IN (20,22) GROUP BY e.hub,e.room",
                (owner, owner),
            ):
                activity.setdefault(address, {})[channel] = latest
                if count:
                    unread.setdefault(address, {})[channel] = count
            hubs = []
            for address, name, rooms, autoconnect in self.db.execute(
                "SELECT address,name,rooms,autoconnect FROM hubs WHERE owner=? ORDER BY name",
                (owner,),
            ):
                session = self.sessions.get((owner, address))
                hubs.append(
                    {
                        **cached.get(address, {}),
                        "saved": True,
                        "address": address,
                        "name": name,
                        "rooms": json.loads(rooms),
                        "phase": session.phase if session else "disconnected",
                        "error": session.error if session else None,
                        "joined": sorted(session.joined) if session else [],
                        "members": {
                            room: list(members)
                            for room, members in session.members.items()
                        }
                        if session
                        else {},
                        "limits": dict(session.limits) if session else {},
                        "capabilities": list(session.capabilities) if session else [],
                        "autoconnect": bool(autoconnect),
                        "unread": unread.get(address, {}),
                        "activity": activity.get(address, {}),
                        "availableRooms": session.available_rooms
                        if directory and session and session.room_list_loaded
                        else cached.get(address, {}).get("availableRooms", []),
                        "roomListLoaded": bool(session and session.room_list_loaded)
                        or address in cached,
                        "roomListPending": bool(
                            session and time.monotonic() < session.list_deadline
                        ),
                    }
                )
            saved_addresses = {item["address"] for item in hubs}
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
                for message in messages:
                    message["kind"] = message_kind(message["kind"], message["body"])
            return {
                "hubs": hubs
                + [
                    item
                    for address, item in cached.items()
                    if address not in saved_addresses
                ],
                "messages": messages,
                "fetch": self.catalog.status(owner),
            }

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
                "INSERT OR IGNORE INTO hubs(owner,address,name,rooms) VALUES(?,?,?,?)",
                (owner, address, name, "[]"),
            )
            self.db.execute(
                "UPDATE hubs SET autoconnect=1 WHERE owner=? AND address=?",
                (owner, address),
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
            session.name = name
            self.sessions[key] = session
            threading.Thread(target=session.connect, daemon=True).start()
            return self.status(owner)

    def action(self, owner, address, action, room=None, text=None):
        self._profile(owner)
        with self.lock:
            session = self.sessions.get((owner, address))
            if action == "forget":
                if session:
                    if session.room_list_loaded:
                        self.catalog.save(session)
                    session.close()
                    self.sessions.pop((owner, address), None)
                self.retry.pop((owner, address), None)
                self.db.execute(
                    "DELETE FROM hubs WHERE owner=? AND address=?", (owner, address)
                )
                self.db.commit()
                return self.status(owner)
            if action == "disconnect":
                self.db.execute(
                    "UPDATE hubs SET autoconnect=0 WHERE owner=? AND address=?",
                    (owner, address),
                )
                self.db.commit()
                if session:
                    session.close()
                return self.status(owner)
            if not session or session.phase != "connected":
                raise ValueError("Connect to this hub first")
            if action == "list":
                session.request_rooms()
                return self.status(owner, address)
            room = wire.room_name(room)
            saved = json.loads(
                self.db.execute(
                    "SELECT rooms FROM hubs WHERE owner=? AND address=?",
                    (owner, address),
                ).fetchone()[0]
            )
            if action == "join":
                if room not in saved and len(saved) >= session.limit(
                    "max_rooms_per_session", 32
                ):
                    raise ValueError("This hub’s saved room limit has been reached")
                session.send(wire.JOIN, room)
                if room not in saved:
                    saved.append(room)
            elif action == "part":
                session.send(wire.PART, room)
                saved = [r for r in saved if r != room]
            elif action == "send":
                if room not in session.joined:
                    raise ValueError("Wait for the hub to confirm joining this room")
                kind, text = outgoing(text)
                if (
                    not isinstance(text, str)
                    or not text.strip()
                    or len(text.encode("utf-8"))
                    > session.limit("max_msg_body_bytes", 350)
                ):
                    raise ValueError(
                        f"Messages must contain 1–{session.limit('max_msg_body_bytes', 350)} UTF-8 bytes"
                    )
                event = session.send(kind, room, text)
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
        if session.temporary:
            return
        body = message_text(event.get(6))
        room = event.get(5) or "*"
        if room != "*" and room not in session.joined:
            return
        nick = event.get(7)
        nick = nick[:128] if isinstance(nick, str) else ""
        with self.lock:
            if not pending and confirm_echo(self.db, session, event, room, body[:4096]):
                self.db.commit()
                return
            inserted = self.db.execute(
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
            if event[1] == wire.NOTICE and inserted.rowcount:
                # A new notice replaces identical earlier notices from this sender.
                # Replaying an already stored packet does not change its timestamp.
                self.db.execute(
                    "DELETE FROM events WHERE owner=? AND hub=? AND room=? AND sender=? AND body=? AND kind=? AND mid<>?",
                    (
                        session.owner,
                        session.address,
                        room,
                        event[4].hex(),
                        body[:4096],
                        wire.NOTICE,
                        event[2].hex(),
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
        self.members, self.limits, self.capabilities = {}, {}, []
        self.sent_times = deque()
        self.pending_joins, self.pending_parts = set(), set()
        self.cancel = threading.Event()
        self.hub_identity = None
        self.available_rooms = []
        self.room_list_loaded = False
        self.list_deadline = 0
        self.list_started = False
        self.list_updated = 0
        self.list_saved = 0
        self.temporary = False
        self.name = address[:8]

    def request_rooms(self):
        if time.monotonic() < self.list_deadline:
            return
        self.room_list_loaded = False
        self.send(wire.MSG, body="/list")
        self.list_deadline = time.monotonic() + 30
        self.list_started = False

    def room_notice(self, text):
        """Only authenticated hub notices may populate the public room directory."""
        if not isinstance(text, str) or time.monotonic() > self.list_deadline:
            return
        if text == "No public rooms registered":
            self.available_rooms = []
            self.room_list_loaded = True
            self.list_deadline = 0
            self.list_updated = time.monotonic()
            return True
        lines = text.splitlines()
        if lines and lines[0].strip() == "Registered public rooms:":
            self.available_rooms = []
            self.room_list_loaded = self.list_started = True
            lines = lines[1:]
        elif not self.list_started or not text.startswith("  "):
            return
        for line in lines:
            name, _, topic = line.strip().partition(" - ")
            keyed = "[+k]" in name
            name = name.replace("[+k]", "").strip()
            try:
                name = wire.room_name(name)
            except ValueError:
                continue
            entry = {"name": name, "topic": topic[:512], "keyed": keyed}
            if len(self.available_rooms) < 256 and not any(
                r["name"] == name for r in self.available_rooms
            ):
                self.available_rooms.append(entry)
        self.list_updated = time.monotonic()
        return True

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
            deadline = time.monotonic() + connection_timeout(link) + 30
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
            self.send(wire.HELLO, body={0: "ciXnet", 1: installed_version(), 2: []})

    def limit(self, name, default):
        return min(default, self.limits.get(name, default))

    def send(self, kind, room=None, body=None):
        if kind != wire.HELLO and self.phase != "connected":
            raise ValueError("Wait for the hub welcome")
        if room and len(room.encode("utf-8")) > self.limit("max_room_name_bytes", 64):
            raise ValueError("Room name exceeds this hub’s limit")
        chat = kind in (wire.MSG, wire.NOTICE, wire.ACTION)
        now = time.monotonic()
        while self.sent_times and self.sent_times[0] <= now - 60:
            self.sent_times.popleft()
        rate = self.limits.get("rate_limit_msgs_per_minute")
        if chat and rate and len(self.sent_times) >= rate:
            raise ValueError("Hub message rate limit reached; try again shortly")
        nick = self.nick.encode("utf-8")[: self.limit("max_nick_bytes", 32)].decode(
            "utf-8", errors="ignore"
        )
        event = wire.envelope(kind, self.identity.hash, room, body, nick)
        data = wire.encode(event, self.link.MDU)
        if kind == wire.JOIN:
            self.pending_joins.add(room)
        elif kind == wire.PART:
            self.pending_parts.add(room)
        if RNS.Packet(self.link, data).send() is False:
            raise ValueError("Hub send failed")
        if chat:
            self.sent_times.append(now)
        return event

    def accept_welcome(self, event):
        self.phase = "connected"
        self.limits, self.capabilities = welcome(event.get(6))
        body = event.get(6)
        if isinstance(body, dict) and isinstance(body.get(0), str):
            self.name = body[0][:128]
            self.manager.db.execute(
                "UPDATE hubs SET name=? WHERE owner=? AND address=?",
                (self.name, self.owner, self.address),
            )
            self.manager.db.commit()
        row = self.manager.db.execute(
            "SELECT rooms FROM hubs WHERE owner=? AND address=?",
            (self.owner, self.address),
        ).fetchone()
        rooms = json.loads(row[0]) if row and not self.temporary else []
        if self.temporary:
            self.request_rooms()
        for saved in rooms[: self.limit("max_rooms_per_session", 32)]:
            if len(saved.encode("utf-8")) <= self.limit("max_room_name_bytes", 64):
                self.send(wire.JOIN, saved)

    def update_membership(self, kind, room, members):
        if room not in self.joined | self.pending_joins | self.pending_parts:
            return
        # JOINED can also announce another member. Only a reply to
        # our pending join confirms our own membership.
        snapshot = member_list(members)
        if snapshot is not None and room in self.joined | self.pending_joins:
            self.members[room] = snapshot
        elif kind == wire.PARTED and isinstance(members, bytes):
            self.members[room] = [
                member
                for member in self.members.get(room, [])
                if member != members.hex()
            ]
        if kind == wire.JOINED and room in self.pending_joins:
            self.pending_joins.discard(room)
            self.joined.add(room)
        elif kind == wire.PARTED and (
            room in self.pending_parts
            or members == self.identity.hash
            or members is None
        ):
            self.pending_parts.discard(room)
            self.joined.discard(room)
            self.members.pop(room, None)

    def receive(self, data, packet):
        try:
            event = wire.decode(data)
            kind, sender, room = event[1], event[4], event.get(5)
            with self.manager.lock:
                if self.cancel.is_set():
                    return
                if kind == wire.PING and self.phase == "connected":
                    self.send(wire.PONG, body=event.get(6))
                elif (
                    kind == wire.WELCOME
                    and sender == self.hub_identity.hash
                    and self.phase == "handshaking"
                ):
                    self.accept_welcome(event)
                elif (
                    kind in (wire.JOINED, wire.PARTED)
                    and sender == self.hub_identity.hash
                    and room
                    and self.phase == "connected"
                ):
                    self.update_membership(kind, room, event.get(6))
                elif (
                    kind in (wire.MSG, wire.NOTICE, wire.ACTION)
                    and self.phase == "connected"
                ):
                    if (
                        kind == wire.NOTICE
                        and sender == self.hub_identity.hash
                        and self.room_notice(event.get(6))
                    ):
                        return
                    self.manager.record(self, event)
                elif kind == wire.ERROR and sender == self.hub_identity.hash:
                    self.error = message_text(event.get(6))[:1024]
                    if self.phase == "handshaking":
                        self.phase = "failed"
                        if self.link:
                            self.link.teardown()
        except Exception as error:
            # Network input must never unwind Reticulum's receive callback.
            RNS.log("Ignored RRC packet: " + str(error), RNS.LOG_DEBUG)

    def closed(self, link):
        with self.manager.lock:
            if self.phase != "failed":
                self.phase = "disconnected"
            self.joined.clear()
            self.members.clear()

    def close(self):
        self.cancel.set()
        self.phase = "disconnected"
        if self.link:
            self.link.teardown()
        self.joined.clear()
        self.members.clear()
