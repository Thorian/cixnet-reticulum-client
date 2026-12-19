"""RRC wire, membership, duplicate delivery and identity isolation checks."""

import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import cbor2
import RNS

import rrc_protocol as wire
from discovery_store import DiscoveryStore
from groups import Groups, Session
from profiles import ProfileStore


class GroupsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.profiles = ProfileStore(self.directory)
        self.owner = self.profiles.create("Alice")["id"]
        self.other = self.profiles.create("Bob")["id"]
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        self.identity = RNS.Identity.from_file(
            str(self.directory / (self.owner + ".identity"))
        )
        self.hub = RNS.Identity()
        self.address = RNS.Destination.hash_from_name_and_identity(
            "rrc.hub", self.hub
        ).hex()
        self.session = Session(
            self.manager, self.owner, self.address, self.identity, "Alice"
        )
        self.session.hub_identity = self.hub
        self.session.phase = "connected"
        self.session.joined.add("lobby")
        self.manager.sessions[self.owner, self.address] = self.session
        self.manager.db.execute(
            "INSERT INTO hubs(owner,address,name,rooms) VALUES(?,?,?,?)",
            (self.owner, self.address, "Test hub", '["lobby"]'),
        )
        self.manager.db.commit()

    def tearDown(self):
        self.manager.db.close()
        self.temp.cleanup()

    def test_repeat_room_reads_release_writer_and_keep_tied_events_in_order(self):
        with self.manager.db:
            self.manager.db.executemany(
                "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
                [
                    (
                        self.owner,
                        self.address,
                        mid,
                        "lobby",
                        "peer",
                        "Nick",
                        mid,
                        20,
                        1,
                        1,
                    )
                    for mid in ("z", "a")
                ],
            )
        for _ in range(2):
            result = self.manager.status(self.owner, self.address, "lobby", read=True)
            self.assertFalse(self.manager.db.in_transaction)
        self.assertEqual([m["id"] for m in result["messages"]], ["z", "a"])

    def test_unread_counts_exclude_notices_and_self_and_survive_restart(self):
        for mid, sender, kind in (
            ("a", "peer", 20),
            ("b", "peer", 22),
            ("c", "peer", 21),
            ("d", self.owner, 20),
        ):
            self.manager.db.execute(
                "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    self.owner,
                    self.address,
                    mid,
                    "lobby",
                    sender,
                    "Nick",
                    "Text",
                    kind,
                    1,
                    1,
                ),
            )
        self.manager.db.commit()
        snapshot = self.manager.status(self.owner, directory=False)
        self.assertEqual(snapshot["hubs"][0]["unread"], {"lobby": 2})
        self.assertEqual(snapshot["hubs"][0]["availableRooms"], [])
        self.manager.status(
            self.owner, self.address, "lobby", directory=False, read=True
        )
        self.manager.db.close()
        self.manager = Groups(self.profiles, self.manager.network)
        self.assertEqual(self.manager.status(self.owner)["hubs"][0]["unread"], {})
        self.manager.db.execute(
            "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
            (self.owner, self.address, "e", "lobby", "peer", "Nick", "New", 20, 1, 1),
        )
        self.manager.db.commit()
        self.assertEqual(
            self.manager.status(self.owner)["hubs"][0]["unread"], {"lobby": 1}
        )
        with patch.object(
            self.manager.catalog,
            "entries",
            side_effect=AssertionError("Directory should stay unloaded"),
        ):
            self.manager.status(self.owner, directory=False)

    def test_automatic_chat_packets_display_as_notices_without_unread_badges(self):
        sender = RNS.Identity().hash
        automatic = [
            (wire.MSG, "New on rmap.world (2): Node A | Node B | - https://rmap.world"),
            (
                wire.MSG,
                "Welcome to #lobby, Alice! Ask your question, and give people some time to answer.",
            ),
            (wire.ACTION, "is away (rBrowser2 Auto-away System)"),
        ]
        for kind, text in automatic:
            self.manager.record(
                self.session, wire.envelope(kind, sender, room="lobby", body=text)
            )
        result = self.manager.status(self.owner, self.address, "lobby")
        self.assertEqual(result["hubs"][0]["unread"], {})
        self.assertEqual(result["hubs"][0]["activity"], {})
        self.assertTrue(
            all(message["kind"] == wire.NOTICE for message in result["messages"])
        )
        self.assertEqual(
            self.manager.db.execute(
                "SELECT count(*) FROM events WHERE kind=20"
            ).fetchone()[0],
            2,
        )
        for kind, text in [
            (wire.MSG, "Welcome! How can I help?"),
            (wire.ACTION, "waves hello"),
        ]:
            self.manager.record(
                self.session, wire.envelope(kind, sender, room="lobby", body=text)
            )
        self.assertEqual(
            self.manager.status(self.owner)["hubs"][0]["unread"], {"lobby": 2}
        )
        self.manager.db.close()
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        self.assertEqual(
            self.manager.status(self.owner)["hubs"][0]["unread"], {"lobby": 2}
        )

    def test_reconnect_rejoins_without_fetching_directory(self):
        self.session.phase = "handshaking"
        welcome = wire.encode(wire.envelope(wire.WELCOME, self.hub.hash), 4096)
        with (
            patch.object(self.session, "request_rooms") as request,
            patch.object(self.session, "send") as send,
        ):
            self.session.receive(welcome, None)
            request.assert_not_called()
            send.assert_any_call(wire.JOIN, "lobby")
        self.session.phase = "handshaking"
        self.session.temporary = True
        with patch.object(self.session, "request_rooms") as request:
            self.session.receive(welcome, None)
            request.assert_called_once()

    def test_public_rooms_accept_only_hub_notices(self):
        self.session.list_deadline = float("inf")
        text = (
            "Registered public rooms:\n  lobby - Main room\n  secret [+k] - Private key"
        )
        stranger = RNS.Identity()
        event = wire.envelope(wire.NOTICE, stranger.hash, body=text)
        self.session.receive(wire.encode(event, 4096), None)
        self.assertEqual(self.session.available_rooms, [])
        event = wire.envelope(wire.NOTICE, self.hub.hash, body=text)
        self.session.receive(wire.encode(event, 4096), None)
        self.assertEqual(self.session.available_rooms[0]["name"], "lobby")
        self.assertTrue(self.session.available_rooms[1]["keyed"])
        self.session.room_notice("  another - More rooms")
        self.assertEqual(len(self.session.available_rooms), 3)

    def test_saved_hubs_reconnect_and_manual_disconnect_persists(self):
        self.session.phase = "disconnected"
        with patch.object(self.manager, "connect") as connect:
            self.manager.reconnect_saved()
            connect.assert_called_once_with(self.owner, self.address, "Test hub")
            self.manager.reconnect_saved()
            self.assertEqual(connect.call_count, 1)
        self.manager.action(self.owner, self.address, "disconnect")
        self.assertFalse(self.manager.status(self.owner)["hubs"][0]["autoconnect"])
        self.manager.retry.clear()
        with patch.object(self.manager, "connect") as connect:
            self.manager.reconnect_saved()
            connect.assert_not_called()

    def test_room_catalog_survives_reopen_without_saving_connection(self):
        address = "ab" * 16
        session = Session(self.manager, self.owner, address, self.identity, "Alice")
        session.name = "Cached hub"
        session.available_rooms = [
            {"name": "radio", "topic": "Antennas", "keyed": False}
        ]
        session.list_updated = 123
        self.manager.catalog.save(session)
        self.manager.db.close()
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        cached = next(
            h
            for h in self.manager.status(self.owner)["hubs"]
            if h["address"] == address
        )
        self.assertEqual(cached["availableRooms"][0]["name"], "radio")
        self.assertFalse(cached["saved"])
        self.assertEqual(cached["rooms"], [])
        self.assertFalse(self.manager.catalog.entries(self.other))
        self.assertEqual(
            self.manager.db.execute(
                "SELECT count(*) FROM hubs WHERE address=?", (address,)
            ).fetchone()[0],
            0,
        )

    def test_fetch_visits_sequentially_and_closes_temporary_sessions(self):
        import threading
        import time

        visited, closed = [], []

        class TemporarySession:
            def __init__(session, manager, owner, address, identity, nick):
                session.owner, session.address = owner, address
                session.available_rooms = []
                session.phase = "connecting"
                session.room_list_loaded = False

            def connect(session):
                visited.append(session.address)
                session.phase = "connected"
                session.room_list_loaded = True
                session.list_updated = time.monotonic() - 4

            def close(session):
                closed.append(session.address)

        job = dict(
            running=True,
            total=2,
            completed=0,
            succeeded=0,
            failed=0,
            current="",
            cancelled=False,
            cancel=threading.Event(),
        )
        targets = {"ab" * 16: "First", "cd" * 16: "Second"}
        with patch("groups.Session", TemporarySession):
            self.manager.catalog._fetch(self.owner, targets, job)
        self.assertEqual(visited, list(targets))
        self.assertEqual(closed, visited)
        self.assertEqual(job["succeeded"], 2)
        self.assertFalse(job["running"])
        self.assertEqual(len(self.manager.catalog.entries(self.owner)), 2)
        self.assertEqual(
            self.manager.db.execute("SELECT count(*) FROM hubs").fetchone()[0], 1
        )
        job["cancel"].set()
        self.manager.catalog._fetch(self.owner, {"ef" * 16: "Cancelled"}, job)
        self.assertEqual(len(visited), 2)
        self.assertTrue(job["cancelled"])

    def test_fetch_keeps_existing_link_and_skips_failed_hubs(self):
        import threading
        import time

        session = self.session
        session.room_list_loaded = True
        session.list_updated = time.monotonic() - 4
        job = dict(
            cancel=threading.Event(),
            running=True,
            total=2,
            completed=0,
            succeeded=0,
            failed=0,
            current="",
        )
        with (
            patch.object(session, "request_rooms"),
            patch.object(session, "close") as close,
        ):
            self.assertTrue(
                self.manager.catalog._fetch_one(
                    self.owner,
                    self.address,
                    "Test hub",
                    self.profiles.get(self.owner),
                    self.identity,
                    session,
                    job,
                )
            )
            close.assert_not_called()
        with patch.object(
            self.manager.catalog,
            "_fetch_one",
            side_effect=[ValueError("Unreachable"), True],
        ):
            self.manager.catalog._fetch(
                self.owner, {"ab" * 16: "Offline", "cd" * 16: "Online"}, job
            )
        self.assertEqual(job["completed"], 2)
        self.assertEqual(job["succeeded"], 1)
        self.assertEqual(job["failed"], 1)

    def test_forget_hub_preserves_history_and_cache_and_stops_reconnecting(self):
        self.session.available_rooms = [{"name": "lobby", "topic": "Main room"}]
        self.session.room_list_loaded = True
        self.manager.record(
            self.session, wire.envelope(wire.MSG, self.hub.hash, "lobby", "Keep this")
        )
        self.manager.action(self.owner, self.address, "forget")
        self.assertNotIn((self.owner, self.address), self.manager.sessions)
        cached = self.manager.status(self.owner, self.address, "lobby")
        self.assertFalse(cached["hubs"][0]["saved"])
        self.assertEqual(cached["messages"][0]["body"], "Keep this")
        self.assertEqual(cached["hubs"][0]["availableRooms"][0]["name"], "lobby")
        with patch.object(self.manager, "connect") as connect:
            self.manager.reconnect_saved()
            connect.assert_not_called()

    def test_repeated_notices_keep_latest_without_merging_chat(self):
        first = wire.envelope(wire.NOTICE, self.hub.hash, "lobby", "Welcome")
        latest = wire.envelope(wire.NOTICE, self.hub.hash, "lobby", "Welcome")
        chat = wire.envelope(wire.MSG, self.hub.hash, "lobby", "Welcome")
        self.manager.record(self.session, first)
        self.manager.record(self.session, chat)
        self.manager.record(self.session, latest)
        messages = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(messages), 2)
        self.assertEqual(messages[-1]["id"], latest[2].hex())
        self.manager.record(self.session, latest)
        self.assertEqual(
            self.manager.status(self.owner, self.address, "lobby")["messages"], messages
        )

    def test_rewritten_echo_ids_confirm_one_pending_send_at_a_time(self):
        for _ in range(2):
            self.manager.record(
                self.session,
                wire.envelope(wire.MSG, self.identity.hash, "lobby", "Hello "),
                pending=True,
            )
        echo = wire.envelope(wire.MSG, self.identity.hash, "lobby", "Hello")
        self.manager.record(self.session, echo)
        self.manager.record(self.session, echo)
        messages = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(messages), 2)
        self.assertEqual(sum(m["confirmed"] for m in messages), 1)
        self.manager.record(
            self.session, wire.envelope(wire.MSG, self.identity.hash, "lobby", "Hello")
        )
        messages = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(messages), 2)
        self.assertTrue(all(m["confirmed"] for m in messages))

    def test_other_senders_cannot_confirm_our_pending_messages(self):
        self.manager.record(
            self.session,
            wire.envelope(wire.MSG, self.identity.hash, "lobby", "Hello"),
            pending=True,
        )
        self.manager.record(
            self.session, wire.envelope(wire.MSG, self.hub.hash, "lobby", "Hello")
        )
        messages = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(messages), 2)
        self.assertEqual(messages[0]["confirmed"], 0)

    def test_old_echo_cleanup_runs_only_once(self):
        import time

        now = time.time()
        for mid, confirmed in [("old-pending", 0), ("old-echo", 1)]:
            self.manager.db.execute(
                "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    self.owner,
                    self.address,
                    mid,
                    "lobby",
                    self.owner,
                    "Alice",
                    "Legacy",
                    20,
                    now + confirmed,
                    confirmed,
                ),
            )
        self.manager.db.execute(
            "DELETE FROM group_migrations WHERE name='rewritten_echoes'"
        )
        self.manager.db.commit()
        self.manager.db.close()
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        self.assertEqual(
            len(self.manager.status(self.owner, self.address, "lobby")["messages"]), 1
        )
        self.manager.db.execute(
            "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?,?)",
            (
                self.owner,
                self.address,
                "intentional-repeat",
                "lobby",
                self.owner,
                "Alice",
                "Legacy",
                20,
                now,
                0,
            ),
        )
        self.manager.db.commit()
        self.manager.db.close()
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        self.assertEqual(
            len(self.manager.status(self.owner, self.address, "lobby")["messages"]), 2
        )

    def test_wire_envelope_and_invalid_input(self):
        event = wire.envelope(wire.MSG, self.identity.hash, "Lobby", "Hello", "Alice")
        packet = wire.encode(event, 400)
        self.assertEqual(cbor2.loads(packet)[6], "Hello")
        self.assertEqual(wire.decode(packet)[5], "lobby")
        for raw in (
            packet + b"x",
            b"x" * 4097,
            cbor2.dumps({0: 1}),
            cbor2.dumps({**event, 4: b"x"}),
        ):
            with self.assertRaises((ValueError, cbor2.CBORDecodeError)):
                wire.decode(raw)
        with self.assertRaises(ValueError):
            wire.encode(
                wire.envelope(wire.MSG, self.identity.hash, "lobby", "🙂" * 100), 400
            )
        self.assertEqual(
            wire.hub_name(cbor2.dumps({"proto": "rrc", "v": 1, "hub": "Example"})),
            "Example",
        )

    def test_duplicate_history_survives_restart_and_is_owner_scoped(self):
        event = wire.envelope(wire.MSG, self.hub.hash, "lobby", "hello", "Someone")
        self.session.receive(cbor2.dumps(event), None)
        self.session.receive(cbor2.dumps(event), None)
        self.assertEqual(
            len(self.manager.status(self.owner, self.address, "lobby")["messages"]), 1
        )
        self.assertEqual(
            self.manager.status(self.other, self.address, "lobby")["messages"], []
        )
        self.manager.db.close()
        self.manager = Groups(self.profiles, SimpleNamespace(phase="running"))
        result = self.manager.status(self.owner, self.address, "lobby")
        self.assertEqual(result["messages"][0]["body"], "hello")
        self.assertEqual(result["hubs"][0]["phase"], "disconnected")

    def test_join_confirmation_and_ping_echo(self):
        self.session.joined.clear()
        self.session.pending_joins.add("lobby")
        self.session.receive(
            cbor2.dumps(wire.envelope(wire.JOINED, self.hub.hash, "lobby", [])), None
        )
        self.assertIn("lobby", self.session.joined)
        self.session.receive(
            cbor2.dumps(wire.envelope(wire.JOINED, self.hub.hash, "unsolicited", [])),
            None,
        )
        self.assertNotIn("unsolicited", self.session.joined)
        with patch.object(self.session, "send") as send:
            self.session.receive(
                cbor2.dumps(wire.envelope(wire.PING, self.hub.hash, body=b"nonce")),
                None,
            )
            send.assert_called_once_with(wire.PONG, body=b"nonce")
        with self.assertRaises(ValueError):
            self.manager.action(self.owner, self.address, "send", "notjoined", "No")

    def test_unjoined_room_and_unknown_types_do_not_create_history(self):
        for kind, room in ((wire.MSG, "unknown"), (99, "lobby")):
            self.session.receive(
                cbor2.dumps(wire.envelope(kind, self.hub.hash, room, "ignored")), None
            )
        self.assertEqual(
            self.manager.status(self.owner, self.address, "lobby")["messages"], []
        )

    def test_discovery_retention_is_bounded_and_keeps_real_age(self):
        store = DiscoveryStore(self.directory, limit=2)
        for index in range(3):
            store.remember(
                {
                    "address": f"{index:032x}",
                    "kind": "node",
                    "received": time.time() + index,
                }
            )
        store.remember({"address": "f" * 32, "kind": "unknown", "received": 99})
        store = DiscoveryStore(self.directory, limit=2)
        entries = store.load()
        self.assertEqual(list(entries), [f"{i:032x}" for i in (1, 2)])
        self.assertGreater(entries[f"{1:032x}"]["received"], time.time() - 5)

    def test_outgoing_history_waits_for_the_hub_echo(self):
        event = wire.envelope(wire.MSG, self.identity.hash, "lobby", "pending", "Alice")
        with patch.object(self.session, "send", return_value=event):
            self.manager.action(self.owner, self.address, "send", "lobby", "pending")
        self.assertEqual(
            self.manager.status(self.owner, self.address, "lobby")["messages"][0][
                "confirmed"
            ],
            0,
        )
        self.session.receive(cbor2.dumps(event), None)
        messages = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(messages), 1)
        self.assertEqual(messages[0]["confirmed"], 1)

    def test_ping_before_welcome_is_ignored(self):
        self.session.phase = "handshaking"
        with patch.object(self.session, "send") as send:
            self.session.receive(
                cbor2.dumps(wire.envelope(wire.PING, self.hub.hash, body=b"nonce")),
                None,
            )
            send.assert_not_called()
        with self.assertRaisesRegex(ValueError, "welcome"):
            self.session.send(wire.PONG)

    def test_hello_uses_installed_version(self):
        link = Mock()
        with (
            patch.object(self.session, "send") as send,
            patch("groups.installed_version", return_value="0.2.5"),
        ):
            self.session.established(link)
        send.assert_called_once_with(wire.HELLO, body={0: "ciXnet", 1: "0.2.5", 2: []})

    def test_welcome_metadata_and_room_limits(self):
        self.session.phase = "handshaking"
        body = {
            0: "Hub name",
            2: {"example": True, "disabled": False},
            3: {
                "max_msg_body_bytes": 5,
                "max_rooms_per_session": 1,
                "max_nick_bytes": True,
            },
        }
        with patch.object(self.session, "send") as send:
            self.session.receive(
                cbor2.dumps(wire.envelope(wire.WELCOME, self.hub.hash, body=body)), None
            )
        send.assert_called_once_with(wire.JOIN, "lobby")
        hub = self.manager.status(self.owner)["hubs"][0]
        self.assertEqual(hub["name"], "Hub name")
        self.assertEqual(hub["capabilities"], ["example"])
        self.assertNotIn("max_nick_bytes", hub["limits"])
        with self.assertRaisesRegex(ValueError, "1–5"):
            self.manager.action(self.owner, self.address, "send", "lobby", "too long")
        with self.assertRaisesRegex(ValueError, "room limit"):
            self.manager.action(self.owner, self.address, "join", "another")

    def test_commands_send_action_and_notice_types_and_confirm_echoes(self):
        for text, kind, body in (
            ("/me waves", wire.ACTION, "waves"),
            ("/notice Maintenance", wire.NOTICE, "Maintenance"),
        ):
            event = wire.envelope(kind, self.identity.hash, "lobby", body, "Alice")
            with patch.object(self.session, "send", return_value=event) as send:
                self.manager.action(self.owner, self.address, "send", "lobby", text)
                send.assert_called_once_with(kind, "lobby", body)
            event[2] = kind.to_bytes(8, "big")
            self.session.receive(cbor2.dumps(event), None)
        rows = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(row["confirmed"] for row in rows))
        self.assertEqual({row["kind"] for row in rows}, {wire.ACTION, wire.NOTICE})

    def test_member_snapshots_and_parted_identity(self):
        members = [self.identity.hash, self.hub.hash]
        self.session.receive(
            cbor2.dumps(wire.envelope(wire.JOINED, self.hub.hash, "lobby", members)),
            None,
        )
        self.assertEqual(
            self.session.members["lobby"], sorted(member.hex() for member in members)
        )
        self.session.receive(
            cbor2.dumps(
                wire.envelope(wire.PARTED, self.hub.hash, "lobby", self.hub.hash)
            ),
            None,
        )
        self.assertEqual(self.session.members["lobby"], [self.identity.hash.hex()])
        self.assertIn("lobby", self.session.joined)
        self.session.receive(
            cbor2.dumps(
                wire.envelope(wire.PARTED, self.hub.hash, "lobby", self.identity.hash)
            ),
            None,
        )
        self.assertNotIn("lobby", self.session.members)
        self.assertNotIn("lobby", self.session.joined)

    def test_structured_payload_is_visible_as_data(self):
        self.session.receive(
            cbor2.dumps(
                wire.envelope(
                    wire.MSG, self.hub.hash, "lobby", {"text": "hello", "data": b"abc"}
                )
            ),
            None,
        )
        rows = self.manager.status(self.owner, self.address, "lobby")["messages"]
        self.assertIn("Structured message:", rows[0]["body"])
        self.assertIn("hello", rows[0]["body"])
        self.assertIn("616263", rows[0]["body"])

    def test_send_obeys_nickname_room_and_rate_limits(self):
        self.session.link = SimpleNamespace(MDU=4096)
        self.session.limits = {
            "max_nick_bytes": 3,
            "max_room_name_bytes": 5,
            "rate_limit_msgs_per_minute": 1,
        }
        with patch("groups.RNS.Packet") as packet:
            event = self.session.send(wire.MSG, "lobby", "hello")
            self.assertEqual(event[7], "Ali")
            with self.assertRaisesRegex(ValueError, "rate limit"):
                self.session.send(wire.MSG, "lobby", "again")
            with self.assertRaisesRegex(ValueError, "Room name"):
                self.session.send(wire.JOIN, "toolong")
        self.assertEqual(packet.call_count, 1)

    def test_refused_handshake_closes_and_structured_error_is_visible(self):
        self.session.phase = "handshaking"
        self.session.link = Mock()
        self.session.receive(
            cbor2.dumps(
                wire.envelope(wire.ERROR, self.hub.hash, body={"error": "Refused"})
            ),
            None,
        )
        self.assertEqual(self.session.phase, "failed")
        self.assertIn("Refused", self.session.error)
        self.session.link.teardown.assert_called_once()
