"""Store-and-forward guarantees, independent relay receipts, and receipt authentication."""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import test_core  # noqa: F401 - load external source dependencies before imports.

import LXMF  # isort: skip
from messaging import Messaging
from outbox import RECEIPT_TYPE


class OutboxTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = Messaging(Path(self.temp.name))
        self.owner = "a" * 32
        self.peer = "b" * 32
        self.ident = "c" * 64
        self.servers = ["d" * 32, "e" * 32, "f" * 32]
        self.app.outbox.servers = self.servers
        self.app.store(
            self.ident, self.owner, self.peer, "out", "Durable message", "queued"
        )
        self.app.db.execute(
            "INSERT INTO outbox(id,owner,packed,fields,attempts,due,last_error) VALUES (?,?,NULL,?,0,0,'')",
            (self.ident, self.owner, b""),
        )
        self.app.db.execute(
            "INSERT INTO sent_messages VALUES (?,?,?,?)",
            (self.ident, self.owner, self.ident, self.peer),
        )
        self.app.db.commit()

    def tearDown(self):
        self.app.db.close()
        self.temp.cleanup()

    def batch(self, count):
        routes = {
            server: (
                Mock(),
                Mock(
                    hash=bytes.fromhex(self.ident),
                    desired_method=LXMF.LXMessage.PROPAGATED,
                ),
            )
            for server in self.servers[:count]
        }
        batch = dict(routes=routes, done=False, started=True, finished=set())
        self.app.pending[self.ident] = batch
        self.app.outbox.active.add(self.owner)
        return routes

    def test_unpacked_fields_count_toward_outbox_limit(self):
        box = self.app.outbox
        self.app.profiles[self.owner] = dict(icon="account", color="green")
        with self.app.db:
            self.app.db.execute("UPDATE outbox SET fields=?", (bytes(1024),))
        with (
            patch.object(box, "MAX_BYTES", 1024),
            patch.object(box, "prepare", return_value=None),
        ):
            with self.assertRaisesRegex(ValueError, "outbox is full"):
                box.enqueue(self.owner, self.peer, "Next", [])

    def test_inactive_owners_do_not_block_receipts(self):
        self.mailbox_router()
        with self.app.db:
            self.app.db.executemany(
                "INSERT INTO receipt_requests VALUES (?,?,?)",
                [(str(i), self.ident, self.peer) for i in range(4)]
                + [(self.owner, self.ident, self.peer)],
            )
        with patch.object(self.app.outbox, "enqueue") as enqueue:
            self.app.outbox.prepare_receipts()
            enqueue.assert_called_once_with(
                self.owner, self.peer, "Delivery receipt", [], receipt_for=self.ident
            )

    def test_new_relay_list_starts_a_full_mailbox_round(self):
        box = self.app.outbox
        box.sync_rounds[self.owner] = 1
        box.sync_index[self.owner] = 2
        box.configure({"propagationServers": self.servers})
        router = self.mailbox_router()
        with patch("outbox.RNS.Transport.has_path", return_value=True):
            box.sync_due()
        router.set_outbound_propagation_node.assert_called_once_with(
            bytes.fromhex(self.servers[0])
        )
        self.assertEqual(box.sync_rounds[self.owner], 2)

    def test_failed_route_cleanup_does_not_skip_other_relays(self):
        routes = self.batch(3)
        routes[self.servers[0]][0].cancel_outbound.side_effect = OSError("offline")
        with self.assertLogs("outbox", level="WARNING"):
            self.app.outbox.cancel(self.owner, self.ident)
        for router, message in routes.values():
            router.cancel_outbound.assert_called_once_with(message.hash)
        self.assertEqual(self.app.history(self.owner)[0]["status"], "cancelled")

    def test_one_relay_receipt_does_not_cancel_other_copies(self):
        routes = self.batch(3)
        first = self.servers[0]
        self.app.outbox.finish_route(
            self.ident, self.owner, first, routes[first][1], True
        )
        for router, message in routes.values():
            router.cancel_outbound.assert_not_called()
        self.assertIsNotNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        self.assertEqual(
            self.app.db.execute("SELECT count(*) FROM relay_copies").fetchone()[0], 1
        )
        for server in self.servers[1:]:
            self.app.outbox.finish_route(
                self.ident, self.owner, server, routes[server][1], True
            )
        self.assertIsNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        self.assertEqual(self.app.history(self.owner)[0]["status"], "stored_on_relays")

    def test_unreachable_relay_remains_pending_after_restart(self):
        routes = self.batch(2)
        for server, (router, message) in routes.items():
            self.app.outbox.finish_route(self.ident, self.owner, server, message, True)
        self.app.db.close()
        self.app = Messaging(Path(self.temp.name))
        self.assertIsNotNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        self.assertEqual(
            self.app.db.execute("SELECT count(*) FROM relay_copies").fetchone()[0], 2
        )
        self.assertEqual(self.app.history(self.owner)[0]["status"], "queued")

    def test_only_signed_receipt_from_expected_recipient_completes_all_copies(self):
        routes = self.batch(2)
        receipt = Mock(
            signature_validated=True,
            source_hash=bytes.fromhex("1" * 32),
            fields={
                LXMF.FIELD_CUSTOM_TYPE: RECEIPT_TYPE,
                LXMF.FIELD_CUSTOM_DATA: self.ident,
            },
        )
        self.app.receive(self.owner, receipt)
        self.assertIsNotNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        receipt.source_hash = bytes.fromhex(self.peer)
        receipt.signature_validated = False
        self.app.receive(self.owner, receipt)
        self.assertIsNotNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        receipt.signature_validated = True
        self.app.receive(self.owner, receipt)
        self.assertIsNone(self.app.db.execute("SELECT 1 FROM outbox").fetchone())
        self.assertEqual(self.app.history(self.owner)[0]["status"], "delivered")
        for router, message in routes.values():
            router.cancel_outbound.assert_called_once_with(message.hash)

    def test_unknown_recipient_and_attachment_are_saved_before_any_delivery(self):
        self.app.profiles[self.owner] = dict(icon="account", color="green")
        self.app.routers[self.owner] = (Mock(), Mock())
        with patch.object(self.app.outbox, "prepare", return_value=None):
            saved = self.app.outbox.enqueue(
                self.owner,
                "2" * 32,
                "Offline",
                [dict(name="note.txt", data=b"kept", image=False)],
            )
        self.assertEqual(self.app.attachment(self.owner, saved["id"], 0)[1], b"kept")
        self.assertTrue(
            any(
                item["id"] == saved["id"] and item["queued"]
                for item in self.app.history(self.owner)
            )
        )

    def test_delivery_wakes_only_queued_messages_for_same_owner_and_peer(self):
        cases = [
            ("1" * 64, self.owner, self.peer, "queued", 0),
            ("2" * 64, self.owner, "9" * 32, "queued", 900),
            ("3" * 64, "8" * 32, self.peer, "queued", 900),
            ("4" * 64, self.owner, self.peer, "sending", 900),
        ]
        for ident, owner, peer, status, expected in cases:
            self.app.store(ident, owner, peer, "out", "Pending", status)
            self.app.db.execute(
                "INSERT INTO outbox(id,owner,attempts,due) VALUES (?,?,6,900)",
                (ident, owner),
            )
        self.app.db.commit()
        self.app.outbox.complete(self.ident, self.owner)
        for ident, owner, peer, status, expected in cases:
            self.assertEqual(
                self.app.db.execute(
                    "SELECT due,attempts FROM outbox WHERE id=? AND owner=?",
                    (ident, owner),
                ).fetchone(),
                (expected, 6),
            )
        # A duplicate delivery callback must leave subsequent retry delays alone.
        self.app.db.execute("UPDATE outbox SET due=900")
        self.app.db.commit()
        self.app.outbox.complete(self.ident, self.owner)
        self.assertEqual(
            self.app.db.execute("SELECT min(due) FROM outbox").fetchone()[0], 900
        )

    def test_newly_reachable_relay_joins_an_existing_transfer(self):
        routes = self.batch(1)
        server = self.servers[1]
        router, message = Mock(), Mock()
        self.app.outbox.relay_routers[(self.owner, server)] = router
        with (
            patch("outbox.RNS.Transport.has_path", return_value=True),
            patch.object(self.app.outbox, "prepare", return_value=message),
            patch("outbox.threading.Thread") as thread,
        ):
            self.app.outbox.join_relay(server)
            self.assertIs(routes[server][1], message)
            self.assertTrue(thread.called)
        first = self.servers[0]
        self.app.outbox.finish_route(
            self.ident, self.owner, first, routes[first][1], True
        )
        self.assertIn(self.ident, self.app.pending)

    def mailbox_router(self):
        router, destination = Mock(propagation_transfer_state=0), Mock()
        self.app.routers[self.owner] = (router, destination)
        return router

    def test_configured_interval_schedules_next_mailbox_round(self):
        outbox = self.app.outbox
        outbox.configure(
            {"propagationServers": self.servers[:1], "mailboxCheckMinutes": 2}
        )
        self.mailbox_router()
        with (
            patch("outbox.time.monotonic", return_value=100),
            patch("outbox.RNS.Transport.has_path", return_value=True),
        ):
            outbox.sync(self.owner)
        self.assertEqual(outbox.sync_next[self.owner], 220)

    def test_announce_checks_that_mailbox_first_and_suppresses_recent_repeats(self):
        router = self.mailbox_router()
        outbox = self.app.outbox
        server = self.servers[2]
        with (
            patch("outbox.time.monotonic", return_value=100),
            patch("outbox.RNS.Transport.has_path", return_value=True),
            patch.object(outbox, "join_relay"),
        ):
            outbox.path_available(server)
            outbox.path_available(server)
            self.assertEqual(outbox.sync_priority[self.owner], [server])
            outbox.sync_due()
            router.set_outbound_propagation_node.assert_called_once_with(
                bytes.fromhex(server)
            )
            self.assertEqual(
                router.request_messages_from_propagation_node.call_count, 1
            )
            due = outbox.sync_next[self.owner]
            outbox.path_available(server)
            self.assertEqual(outbox.sync_next[self.owner], due)
            self.assertEqual(outbox.sync_priority[self.owner], [])
        with (
            patch("outbox.time.monotonic", return_value=161),
            patch.object(outbox, "join_relay"),
        ):
            outbox.path_available(server)
            self.assertEqual(outbox.sync_priority[self.owner], [server])
            self.assertEqual(outbox.sync_next[self.owner], 0)

    def test_busy_transfer_preserves_announced_mailbox_for_next_check(self):
        router = self.mailbox_router()
        outbox = self.app.outbox
        server = self.servers[1]
        outbox.active.add(self.owner)
        with (
            patch("outbox.RNS.Transport.has_path", return_value=True),
            patch.object(outbox, "join_relay"),
        ):
            outbox.path_available(server)
            outbox.sync_due()
            router.request_messages_from_propagation_node.assert_not_called()
            self.assertEqual(outbox.sync_priority[self.owner], [server])
            outbox.active.clear()
            outbox.sync_next[self.owner] = 0
            outbox.sync_due()
            router.set_outbound_propagation_node.assert_called_once_with(
                bytes.fromhex(server)
            )

    def test_unknown_relay_announce_does_not_schedule_mailbox_checks(self):
        self.mailbox_router()
        self.app.outbox.path_available("9" * 32)
        self.assertEqual(self.app.outbox.sync_priority, {})

    def test_history_reports_stamp_work_without_replacing_delivery_state(self):
        from types import SimpleNamespace

        message = SimpleNamespace(cixnet_stamp_work=True, progress=0)
        self.app.update(self.ident, self.owner, "sending")
        self.app.pending[self.ident] = {"routes": {"direct": (None, message)}}
        row = next(m for m in self.app.history(self.owner) if m["id"] == self.ident)
        self.assertEqual(row["status"], "sending")
        self.assertEqual(row["send_progress"], {"phase": "stamping"})
        message.cixnet_stamp_work = False
        message.progress = 0.5
        row = next(m for m in self.app.history(self.owner) if m["id"] == self.ident)
        self.assertEqual(row["send_progress"], {"phase": "sending", "percent": 50})
        self.app.update(self.ident, self.owner, "delivered")
        row = next(m for m in self.app.history(self.owner) if m["id"] == self.ident)
        self.assertIsNone(row["send_progress"])
