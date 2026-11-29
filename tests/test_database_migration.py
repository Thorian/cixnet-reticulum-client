"""Migrate real LXMF wire records and original MeshChat SQLite rows read-only."""

import base64
import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import LXMF
import RNS
import test_core  # noqa: F401
from RNS.vendor import umsgpack

from migrate_history import convert_database


class DatabaseMigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_sideband_packed_lxmf_and_paper_records_keep_exact_bytes(self):
        with patch.object(RNS.Transport, "register_destination"):
            local = RNS.Destination(
                RNS.Identity(),
                RNS.Destination.IN,
                RNS.Destination.SINGLE,
                "lxmf",
                "delivery",
            )
            peer = RNS.Destination(
                RNS.Identity(),
                RNS.Destination.IN,
                RNS.Destination.SINGLE,
                "lxmf",
                "delivery",
            )
        path = self.root / "sideband.db"
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE lxm (lxm_hash BLOB PRIMARY KEY, dest BLOB, source BLOB, title BLOB, tx_ts INTEGER, rx_ts INTEGER, state INTEGER, method INTEGER, t_encrypted INTEGER, t_encryption INTEGER, data BLOB, extra BLOB)"
        )
        db.execute("CREATE TABLE conv (dest_context BLOB PRIMARY KEY, name BLOB)")
        db.execute("INSERT INTO conv VALUES (?,?)", (peer.hash, "Friend 🌲".encode()))
        originals = []
        for index, method in enumerate((LXMF.LXMessage.DIRECT, LXMF.LXMessage.PAPER)):
            message = LXMF.LXMessage(
                local,
                peer,
                f"Hello {index}",
                "A title",
                fields={
                    LXMF.FIELD_FILE_ATTACHMENTS: [["note.txt", b"binary\x00file"]],
                    LXMF.FIELD_AUDIO: [3, b"codec2 voice"],
                },
                desired_method=LXMF.LXMessage.DIRECT,
            )
            message.timestamp = 1234 + index
            message.pack()
            data = (
                umsgpack.packb([message.packed, b"paper bytes"])
                if method == LXMF.LXMessage.PAPER
                else message.packed
            )
            originals.append(data)
            db.execute(
                "INSERT INTO lxm VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    message.hash,
                    local.hash,
                    peer.hash,
                    message.title,
                    message.timestamp,
                    message.timestamp,
                    0,
                    method,
                    0,
                    0,
                    data,
                    b"extras",
                ),
            )
        db.commit()
        db.close()
        before = hashlib.sha256(path.read_bytes()).digest()
        data, result = convert_database(path, local.identity.hash.hex(), "sideband")
        self.assertEqual(result["imported"], 2)
        archive = json.loads(data)
        self.assertEqual(archive["names"][peer.hash.hex()], "Friend 🌲")
        for row, original in zip(archive["messages"], originals):
            self.assertEqual(
                base64.b64decode(row["metadata"]["packed_record"]), original
            )
            self.assertEqual(
                base64.b64decode(row["attachments"][0]["data"]), b"binary\x00file"
            )
            self.assertEqual(row["attachments"][1]["audio"], 3)
            self.assertEqual(
                base64.b64decode(row["attachments"][1]["data"]), b"codec2 voice"
            )
        self.assertEqual(hashlib.sha256(path.read_bytes()).digest(), before)
        with self.assertRaisesRegex(ValueError, "selected identity"):
            convert_database(path, "cd" * 16, "sideband")

    def test_original_meshchat_database_with_optional_names(self):
        fixture = Path(__file__).parent / "fixtures"
        bundle = json.loads(
            (fixture / "meshchatx-messages-v2.json").read_text(encoding="utf-8")
        )
        owner = json.loads(
            (fixture / "meshchatx-messages-v2-provenance.json").read_text()
        )["owner"]
        path = self.root / "database.db"
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE lxmf_messages (hash TEXT,source_hash TEXT,destination_hash TEXT,content TEXT,timestamp REAL,fields TEXT)"
        )
        row = bundle["messages"][0]
        db.execute(
            "INSERT INTO lxmf_messages VALUES (?,?,?,?,?,?)",
            tuple(
                row[k]
                for k in (
                    "hash",
                    "source_hash",
                    "destination_hash",
                    "content",
                    "timestamp",
                    "fields",
                )
            ),
        )
        db.commit()
        db.close()
        data, result = convert_database(path, owner, "meshchat")
        self.assertEqual(result["imported"], 1)
        self.assertEqual(
            json.loads(data)["messages"][0]["metadata"]["source_format"],
            "meshchat/sqlite-lxmf-messages",
        )
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE custom_destination_display_names (destination_hash TEXT,display_name TEXT)"
        )
        db.execute(
            "INSERT INTO custom_destination_display_names VALUES (?,?)",
            ("ab" * 16, "Friend"),
        )
        db.commit()
        db.close()
        self.assertEqual(
            json.loads(convert_database(path, owner, "meshchat")[0])["names"][
                "ab" * 16
            ],
            "Friend",
        )

    def test_views_and_live_wal_are_rejected_without_creating_source_files(self):
        path = self.root / "database.db"
        db = sqlite3.connect(path)
        db.execute("CREATE VIEW lxmf_messages AS SELECT 1")
        db.close()
        with self.assertRaises(ValueError):
            convert_database(path, "ab" * 16, "meshchat")
        self.assertEqual(sorted(p.name for p in self.root.iterdir()), ["database.db"])
        Path(str(path) + "-wal").write_bytes(b"uncheckpointed")
        with self.assertRaisesRegex(ValueError, "checkpoint"):
            convert_database(path, "ab" * 16, "meshchat")

    def test_command_line_creates_archive_and_refuses_to_overwrite(self):
        import subprocess
        import sys

        fixture = Path(__file__).parent / "fixtures"
        bundle = json.loads(
            (fixture / "meshchatx-messages-v2.json").read_text(encoding="utf-8")
        )
        owner = json.loads(
            (fixture / "meshchatx-messages-v2-provenance.json").read_text()
        )["owner"]
        source = self.root / "meshchat.db"
        db = sqlite3.connect(source)
        db.execute(
            "CREATE TABLE lxmf_messages (hash TEXT,source_hash TEXT,destination_hash TEXT,content TEXT,timestamp REAL,fields TEXT)"
        )
        row = bundle["messages"][0]
        db.execute(
            "INSERT INTO lxmf_messages VALUES (?,?,?,?,?,?)",
            tuple(
                row[k]
                for k in (
                    "hash",
                    "source_hash",
                    "destination_hash",
                    "content",
                    "timestamp",
                    "fields",
                )
            ),
        )
        db.commit()
        db.close()
        output = self.root / "converted.json"
        command = [
            sys.executable,
            str(Path(__file__).parents[1] / "migrate_history.py"),
            "--format",
            "meshchat",
            "--database",
            str(source),
            "--owner",
            owner,
            "--output",
            str(output),
        ]
        first = subprocess.run(command, capture_output=True, text=True, timeout=30)
        self.assertEqual(first.returncode, 0, first.stderr)
        saved = output.read_bytes()
        second = subprocess.run(command, capture_output=True, text=True, timeout=30)
        self.assertEqual(second.returncode, 1)
        self.assertNotIn("Traceback", second.stderr)
        self.assertEqual(output.read_bytes(), saved)
