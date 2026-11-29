"""RRC wire, membership, duplicate delivery and identity isolation checks."""

import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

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
            "INSERT INTO hubs VALUES(?,?,?,?)",
            (self.owner, self.address, "Test hub", '["lobby"]'),
        )
        self.manager.db.commit()

    def tearDown(self):
        self.manager.db.close()
        self.temp.cleanup()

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
                {"address": f"{index:032x}", "kind": "node", "received": index + 1}
            )
        store.remember({"address": "f" * 32, "kind": "unknown", "received": 99})
        store = DiscoveryStore(self.directory, limit=2)
        entries = store.load()
        self.assertEqual(list(entries), [f"{i:032x}" for i in (1, 2)])
        self.assertEqual(entries[f"{1:032x}"]["received"], 2)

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
