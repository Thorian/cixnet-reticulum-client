"""Pairing authorization and durable mutation replay protections."""

import json
import sqlite3
import sys
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import test_core  # noqa: F401, I001 - bootstrap local upstream paths first

import RNS

from pairing import CHUNK, Pairing, load_pairing_identity, validate_invite


class PairingPolicyTests(unittest.TestCase):
    def setUp(self):
        self.pairing = Pairing.__new__(Pairing)
        self.pairing.lock = threading.RLock()
        self.pairing.remote = None
        self.pairing.db = sqlite3.connect(":memory:")
        self.pairing.db.executescript(
            "CREATE TABLE devices(hash TEXT,public TEXT,name TEXT,owners TEXT,role TEXT,endpoint TEXT); CREATE TABLE requests(device TEXT,id TEXT,digest TEXT,created REAL,result BLOB,PRIMARY KEY(device,id));"
        )
        self.pairing.db.execute(
            "INSERT INTO devices VALUES (?,?,?,?,?,?)",
            ("desktop", "", "Desktop", '["owner"]', "desktop", "{}"),
        )
        self.pairing.db.commit()
        self.pairing.app = SimpleNamespace(
            protection=SimpleNamespace(require_unlocked=Mock()),
            post=Mock(return_value={"id": "accepted"}),
            get=Mock(
                return_value={
                    "token": "NEVER SHARE",
                    "profiles": [{"id": "owner"}, {"id": "private"}],
                }
            ),
        )

    def tearDown(self):
        self.pairing.db.close()

    def request(self, path="/api/messaging/send", **changes):
        return {
            "id": "ab" * 16,
            "created": time.time(),
            "path": path,
            "body": {"owner": "owner", "content": "hello"},
            **changes,
        }

    def test_interrupted_requests_only_show_resend_advice_for_messages(self):
        self.pairing.rpc_lock = threading.Lock()
        link = self.pairing.link = Mock(status=RNS.Link.ACTIVE)
        link.request.return_value = None
        for path in ("attachment", "history", "send", "forward"):
            with self.subTest(path=path), self.assertRaises(ValueError) as raised:
                self.pairing.call("/api/messaging/" + path, {})
            self.assertIn("interrupted", str(raised.exception))
            self.assertEqual(
                "sending again" in str(raised.exception), path in {"send", "forward"}
            )
        self.assertEqual(link.request.call_count, 4)

    def test_paired_desktop_can_request_local_discovery_scan(self):
        request = self.request("/api/settings/discovery/scan", body={})
        self.pairing._dispatch("desktop", request)
        self.pairing.app.post.assert_called_once_with(
            "/api/settings/discovery/scan", {}
        )
        self.pairing._dispatch("desktop", request)
        self.assertEqual(self.pairing.app.post.call_count, 1)

    def test_discovery_and_memory_reads_do_not_fill_the_mutation_journal(self):
        for path in ("/api/network/changes", "/api/debug/memory"):
            self.pairing._dispatch("desktop", {"path": path, "body": {}})
        self.assertEqual(
            self.pairing.db.execute("SELECT count(*) FROM requests").fetchone()[0], 0
        )
        self.assertEqual(self.pairing.app.post.call_count, 2)

    def test_finished_download_releases_slot_and_active_transfer_stays_alive(self):
        pairing = self.pairing
        peer = SimpleNamespace(hash=b"desktop")
        pairing._device = Mock(return_value=(None, None, None, None, "desktop"))
        pairing.uploads = {}
        key = (peer.hash.hex(), "file")
        pairing.downloads = {key: (10, b"a" * CHUNK + b"b", "owner")}

        def read(offset, now):
            with patch("pairing.time.monotonic", return_value=now):
                return pairing._receive(
                    "/rpc",
                    {"op": "chunk", "id": "file", "offset": offset},
                    None,
                    None,
                    peer,
                    0,
                )

        self.assertEqual(read(0, 110), {"data": b"a" * CHUNK})
        self.assertEqual(read(CHUNK, 160), {"data": b"b"})
        self.assertFalse(pairing.downloads)

    def test_upload_expiry_counts_idle_time_only(self):
        pairing = self.pairing
        pairing.uploads = {}
        pairing.downloads = {}
        key = ("desktop", "a" * 32)
        data = {"id": key[1], "offset": 0, "data": b"abc"}
        with patch("pairing.time.monotonic", return_value=10):
            pairing._upload_chunk(key[0], data)
        with patch("pairing.time.monotonic", return_value=110):
            pairing._upload_chunk(key[0], {**data, "offset": 3})
        with patch("pairing.time.monotonic", return_value=160):
            pairing._expire_buffers()
        self.assertEqual(pairing.uploads[key][1], b"abcabc")
        with patch("pairing.time.monotonic", return_value=231):
            pairing._expire_buffers()
        self.assertFalse(pairing.uploads)

    def test_revoking_a_device_releases_only_its_transfers(self):
        pairing = self.pairing
        pairing.links = {}
        pairing.uploads = {("desktop", "first"): [], ("other", "second"): []}
        pairing.downloads = dict(pairing.uploads)
        pairing.revoke("desktop")
        for buffers in (pairing.uploads, pairing.downloads):
            self.assertEqual(list(buffers), [("other", "second")])

    def test_full_journal_releases_database_writer(self):
        db = self.pairing.db
        with db:
            db.executemany(
                "INSERT INTO requests VALUES ('desktop', ?, 'digest', ?, NULL)",
                ((str(i), time.time()) for i in range(10000)),
            )
        with self.assertRaisesRegex(ValueError, "journal is full"):
            self.pairing._dispatch("desktop", self.request())
        self.assertFalse(db.in_transaction)
        self.pairing.app.post.assert_not_called()

    def test_mutations_are_deduplicated_and_changed_payload_rejected(self):
        request = self.request()
        first = self.pairing._dispatch("desktop", request)
        self.assertEqual(self.pairing._dispatch("desktop", request), first)
        self.pairing.app.post.assert_called_once()
        with self.assertRaisesRegex(ValueError, "different content"):
            self.pairing._dispatch(
                "desktop",
                {**request, "body": {"owner": "owner", "content": "different"}},
            )
        self.pairing.db.execute("UPDATE requests SET result=NULL")
        with self.assertRaisesRegex(ValueError, "interrupted"):
            self.pairing._dispatch("desktop", request)
        self.pairing.app.post.assert_called_once()

    def test_private_identities_keys_and_revoked_devices_are_denied(self):
        for request in (
            self.request(body={"owner": "private"}),
            self.request("/api/identity/export"),
            self.request("/api/identity/protection/unlock"),
        ):
            with self.assertRaises(ValueError):
                self.pairing._dispatch("desktop", request)
        result = self.pairing._dispatch("desktop", self.request("/api/state"))["result"]
        self.assertNotIn("token", result)
        self.assertEqual(result["profiles"], [{"id": "owner"}])
        self.pairing.db.execute("DELETE FROM devices")
        with self.assertRaisesRegex(ValueError, "revoked"):
            self.pairing._dispatch("desktop", self.request())

    def test_locked_identity_and_stale_mutation_are_denied(self):
        self.pairing.app.protection.require_unlocked.side_effect = ValueError("locked")
        with self.assertRaisesRegex(ValueError, "locked"):
            self.pairing._dispatch("desktop", self.request())
        self.pairing.app.protection.require_unlocked.side_effect = None
        with self.assertRaisesRegex(ValueError, "expired"):
            self.pairing._dispatch("desktop", self.request(created=0))
        self.pairing.app.post.assert_not_called()

    def test_invitation_expiry_public_identity_and_lan_validation(self):
        identity = RNS.Identity()
        destination = RNS.Destination(
            identity, RNS.Destination.OUT, RNS.Destination.SINGLE, "cixnet", "pairing"
        )
        invite = {
            "cixnet": 1,
            "host": "192.168.50.12",
            "port": 4242,
            "public": identity.get_public_key().hex(),
            "destination": destination.hash.hex(),
            "expires": time.time() + 200,
            "secret": "ab" * 32,
        }
        self.assertEqual(
            validate_invite(json.dumps(invite))["destination"], invite["destination"]
        )
        for changes in (
            {"expires": 0},
            {"host": "8.8.8.8"},
            {"host": "127.0.0.1"},
            {"destination": "ab" * 16},
            {"secret": "bad"},
            {"port": True},
        ):
            with self.assertRaises((ValueError, KeyError)):
                validate_invite(json.dumps({**invite, **changes}))

    def test_wrong_secret_expiry_and_replay_never_approve(self):
        pairing = self.pairing
        peer = RNS.Identity()
        pairing.links = {b"link": SimpleNamespace(status=RNS.Link.ACTIVE)}
        pairing.paused = False
        pairing.invite = {
            "secret": "ab" * 32,
            "expires": time.time() + 20,
            "host": "192.168.50.12",
            "port": 4242,
        }
        self.assertIn(
            "error",
            pairing._receive(
                "/hello", {"secret": "wrong"}, b"req", b"link", peer, time.time()
            ),
        )
        self.assertEqual(
            pairing.db.execute("SELECT count(*) FROM devices").fetchone()[0], 1
        )
        result = pairing._receive(
            "/hello",
            {"secret": "ab" * 32, "name": "Phone"},
            b"req",
            b"link",
            peer,
            time.time(),
        )
        self.assertTrue(result["ok"])
        self.assertIn(
            "error",
            pairing._receive(
                "/hello", {"secret": "ab" * 32}, b"req", b"link", peer, time.time()
            ),
        )


class PairingIdentityTests(unittest.TestCase):
    def test_new_key_is_created_once_and_survives_restart(self):
        import tempfile
        from unittest.mock import patch

        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            with patch(
                "pairing.RNS.Identity.from_file", wraps=RNS.Identity.from_file
            ) as load:
                identity = load_pairing_identity(directory)
                load.assert_not_called()
                saved = (directory / "pairing.identity").read_bytes()
                reopened = load_pairing_identity(directory)
            self.assertEqual(identity.hash, reopened.hash)
            self.assertEqual((directory / "pairing.identity").read_bytes(), saved)

    def test_damaged_pairing_identity_is_not_overwritten(self):
        import tempfile
        from unittest.mock import patch

        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            path = directory / "pairing.identity"
            path.write_bytes(b"damaged-key")
            with patch("pairing.RNS.Identity.from_file", return_value=None):
                with self.assertRaisesRegex(ValueError, "saved pairing identity"):
                    load_pairing_identity(directory)
            self.assertEqual(path.read_bytes(), b"damaged-key")
