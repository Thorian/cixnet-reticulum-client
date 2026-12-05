"""Conversation actions preserve identity boundaries and standard LXMF fields."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import LXMF
import RNS
import test_core  # noqa: F401

from history_archive import export_history, import_history
from messaging import Messaging


class ConversationToolTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name)
        self.app = Messaging(self.path)
        self.owner, self.peer, self.ident = "a" * 32, "b" * 32, "c" * 64
        self.app.routers[self.owner] = (Mock(), Mock())
        self.app.profiles[self.owner] = {"symbol": "account", "color": "green"}
        self.app.store(
            self.ident,
            self.owner,
            self.peer,
            "in",
            "Original",
            "received",
            [{"name": "note.txt", "data": b"notes", "image": False}],
        )

    def tearDown(self):
        self.app.db.close()
        self.temp.cleanup()

    def test_delete_message_keeps_other_identity_and_cancels_pending_send(self):
        other = "f" * 32
        self.app.store(self.ident, other, self.peer, "in", "Other copy", "received", [])
        router, message = Mock(), Mock()
        batch = dict(owner=self.owner, done=False, routes={"direct": (router, message)})
        self.app.pending[self.ident] = batch
        self.app.outbox.active.add(self.owner)
        self.app.conversations.delete(self.owner, self.peer, self.ident)
        self.assertTrue(batch["done"])
        router.cancel_outbound.assert_called_once_with(message.hash)
        self.assertEqual(self.app.history(self.owner), [])
        self.assertEqual(self.app.history(other)[0]["content"], "Other copy")
        self.assertIsNone(
            self.app.db.execute(
                "SELECT 1 FROM attachments WHERE owner=?", (self.owner,)
            ).fetchone()
        )

    def test_delete_chat_unpins_and_remembers_deleted_ids_after_restart(self):
        self.app.conversations.pin(self.owner, self.peer, True)
        self.app.conversations.delete(self.owner, self.peer)
        self.app.db.close()
        self.app = Messaging(self.path)
        self.assertEqual(self.app.conversations.pins(self.owner), [])
        message = self.reaction(ident=self.ident)
        message.fields = {}
        message.content_as_string = lambda: "Redelivered"
        self.app.receive(self.owner, message)
        self.assertEqual(self.app.history(self.owner), [])

    def test_delete_requires_matching_peer(self):
        self.app.conversations.delete(self.owner, "e" * 32, self.ident)
        self.assertEqual(len(self.app.history(self.owner)), 1)

    def test_pins_survive_restart_and_archive(self):
        self.app.conversations.pin(self.owner, self.peer, True)
        self.assertEqual(self.app.conversations.pins("d" * 32), [])
        archive = export_history(self.app, self.owner)
        self.app.db.close()
        self.app = Messaging(self.path)
        self.assertEqual(self.app.conversations.pins(self.owner), [self.peer])
        self.app.conversations.pin(self.owner, self.peer, False)
        import_history(self.app, self.owner, archive.decode("utf-8"))
        self.assertEqual(self.app.conversations.pins(self.owner), [self.peer])
        with self.assertRaises(ValueError):
            self.app.conversations.pin(self.owner, self.peer, "false")

    def test_pinned_conversation_stays_available_after_snapshot_limit(self):
        self.app.conversations.pin(self.owner, self.peer, True)
        self.app.db.execute("UPDATE messages SET timestamp=1 WHERE id=?", (self.ident,))
        self.app.db.executemany(
            "INSERT INTO messages VALUES (?,?,?,?,?,?,?)",
            [
                (
                    str(number),
                    self.owner,
                    "d" * 32,
                    "in",
                    "Recent",
                    number + 100,
                    "received",
                )
                for number in range(1005)
            ],
        )
        self.app.db.commit()
        self.assertIn(
            self.ident, [message["id"] for message in self.app.history(self.owner)]
        )

    def test_forward_copies_content_and_files_but_not_delivery_metadata(self):
        with patch.object(self.app, "send", return_value={"id": "new"}) as send:
            self.app.conversations.forward(self.owner, self.ident, "d" * 32)
        owner, peer, content, files = send.call_args.args
        self.assertEqual((owner, peer, content), (self.owner, "d" * 32, "Original"))
        self.assertEqual(files[0]["data"], b"notes")
        self.assertFalse(send.call_args.kwargs)
        with self.assertRaises(ValueError):
            self.app.conversations.forward("e" * 32, self.ident, self.peer)

    def reaction(self, emoji="👍", timestamp=10, ident="d" * 64, peer=None, valid=True):
        peer = peer or self.peer
        return Mock(
            signature_validated=valid,
            source_hash=bytes.fromhex(peer),
            hash=bytes.fromhex(ident),
            timestamp=timestamp,
            fields={
                LXMF.FIELD_REACTION: {
                    LXMF.REACTION_TO: bytes.fromhex(self.ident),
                    LXMF.REACTION_CONTENT: emoji.encode(),
                }
            },
            content_as_string=lambda: "",
        )

    def test_received_reactions_replace_without_chat_bubbles_or_notifications(self):
        self.app.on_message = Mock()
        self.app.receive(self.owner, self.reaction())
        self.app.receive(self.owner, self.reaction("❤️", 20, "e" * 64))
        self.app.receive(self.owner, self.reaction())
        history = self.app.history(self.owner)
        self.assertEqual(len(history), 1)
        self.assertEqual(
            history[0]["reactions"], [{"author": self.peer, "content": "❤️"}]
        )
        self.app.on_message.assert_not_called()
        self.app.receive(self.owner, self.reaction("", 30, "f" * 64))
        self.assertEqual(self.app.history(self.owner)[0]["reactions"], [])

    def test_reactions_from_wrong_peer_and_unsigned_messages_cannot_modify_target(self):
        self.app.receive(self.owner, self.reaction(peer="e" * 32))
        self.app.receive(self.owner, self.reaction(valid=False))
        self.assertEqual(self.app.history(self.owner)[0]["reactions"], [])

    def test_outgoing_reaction_uses_standard_fields_and_is_durable(self):
        with patch.object(self.app.outbox, "prepare", return_value=None):
            result = self.app.conversations.react(
                self.owner, self.peer, self.ident, "👍"
            )
        row = self.app.db.execute(
            "SELECT direction FROM messages WHERE owner=? AND id=?",
            (self.owner, result["id"]),
        ).fetchone()
        self.assertEqual(row[0], "system")
        history = self.app.history(self.owner)
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["reactions"], [{"author": "self", "content": "👍"}])
        archive = json.loads(export_history(self.app, self.owner))
        self.assertEqual(
            archive["messages"][0]["metadata"]["reactions"]["self"]["content"], "👍"
        )
        with self.assertRaises(ValueError):
            self.app.conversations.react(self.owner, self.peer, self.ident, "x" * 33)

    def test_signed_upstream_lxmf_reaction_roundtrip(self):
        with patch.object(RNS.Transport, "register_destination"):
            local = RNS.Destination(
                RNS.Identity(),
                RNS.Destination.IN,
                RNS.Destination.SINGLE,
                "lxmf",
                "delivery",
            )
            remote = RNS.Destination(
                RNS.Identity(),
                RNS.Destination.IN,
                RNS.Destination.SINGLE,
                "lxmf",
                "delivery",
            )
        identities = {local.hash: local.identity, remote.hash: remote.identity}
        with (
            patch.object(
                RNS.Identity,
                "recall",
                side_effect=lambda address, **kwargs: identities.get(address),
            ),
            patch.object(
                RNS.Reticulum,
                "get_instance",
                return_value=Mock(is_blackholed=Mock(return_value=False)),
            ),
        ):
            original = LXMF.LXMessage(local, remote, "Wire message")
            original.pack()
            self.app.receive(
                self.owner, LXMF.LXMessage.unpack_from_bytes(original.packed)
            )
            reaction = LXMF.LXMessage(
                local,
                remote,
                "",
                fields={
                    LXMF.FIELD_REACTION: {
                        LXMF.REACTION_TO: original.hash,
                        LXMF.REACTION_CONTENT: "👍".encode(),
                    }
                },
            )
            reaction.pack()
            received = LXMF.LXMessage.unpack_from_bytes(reaction.packed)
            self.assertTrue(received.signature_validated)
            self.app.receive(self.owner, received)
        rows = self.app.history(self.owner)
        target = next(row for row in rows if row["id"] == original.hash.hex())
        self.assertEqual(
            target["reactions"], [{"author": remote.hash.hex(), "content": "👍"}]
        )
        self.assertEqual(len(rows), 2)

    def test_malformed_fields_keep_plain_text_without_crashing_receiver(self):
        message = self.reaction(ident="e" * 64)
        message.fields = ["not a field map"]
        message.content_as_string = lambda: "Plain message"
        self.app.receive(self.owner, message)
        received = next(
            row for row in self.app.history(self.owner) if row["id"] == "e" * 64
        )
        self.assertEqual(received["content"], "Plain message")

    def test_reaction_events_do_not_store_hidden_content_or_files(self):
        message = self.reaction()
        message.content_as_string = lambda: "Unrelated content"
        message.fields[LXMF.FIELD_FILE_ATTACHMENTS] = [
            ["hidden.bin", b"unrelated bytes"]
        ]
        self.app.receive(self.owner, message)
        stored = self.app.db.execute(
            "SELECT content FROM messages WHERE owner=? AND id=?",
            (self.owner, "d" * 64),
        ).fetchone()
        self.assertEqual(stored[0], "")
        self.assertIsNone(
            self.app.db.execute(
                "SELECT 1 FROM attachments WHERE owner=? AND message=?",
                (self.owner, "d" * 64),
            ).fetchone()
        )

    def test_blocked_contact_cannot_be_forwarded_to_or_reacted_to(self):
        self.app.set_blocked(self.owner, self.peer, True)
        with self.assertRaises(ValueError):
            self.app.conversations.react(self.owner, self.peer, self.ident, "👍")
        with self.assertRaises(ValueError):
            self.app.conversations.forward(self.owner, self.ident, self.peer)


if __name__ == "__main__":
    unittest.main()
