import json
import tempfile
import unittest
from pathlib import Path

import LXMF
import test_core  # noqa: F401

import attachments
from history_archive import export_history, import_history
from messaging import Messaging


class AudioTests(unittest.TestCase):
    def test_standard_audio_field_and_malformed_remote_audio(self):
        data = b"OggS" + b"\x00" * 24 + b"OpusHead" + b"fixture"
        items = attachments.validate([dict(name="voice.opus", data=data, audio=16)])
        fields = attachments.to_fields(items)
        self.assertEqual(fields[LXMF.FIELD_AUDIO], [16, data])
        self.assertEqual(attachments.from_fields(fields)[0]["audio"], 16)
        self.assertEqual(attachments.from_fields({LXMF.FIELD_AUDIO: [16, b"webm"]}), [])
        codec2 = attachments.from_fields({LXMF.FIELD_AUDIO: [3, b"codec2"]})
        self.assertEqual(codec2[0]["data"], b"codec2")
        for mode in (True, -1, 256, "16"):
            with self.assertRaises(ValueError):
                attachments.validate([dict(name="voice", data=data, audio=mode)])

    def test_audio_history_backup_round_trip(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "source").mkdir()
            (Path(folder) / "target").mkdir()
            source = Messaging(Path(folder) / "source")
            target = Messaging(Path(folder) / "target")
            owner, peer, ident = "ab" * 16, "cd" * 16, "ef" * 32
            try:
                source.store(
                    ident,
                    owner,
                    peer,
                    "in",
                    "",
                    "delivered",
                    [dict(name="voice.audio", data=b"codec2", image=False, audio=3)],
                )
                archive = export_history(source, owner)
                self.assertEqual(
                    json.loads(archive)["messages"][0]["attachments"][0]["audio"], 3
                )
                import_history(target, owner, archive.decode())
                self.assertEqual(
                    target.db.execute("SELECT data,audio FROM attachments").fetchone(),
                    (b"codec2", 3),
                )
            finally:
                source.db.close()
                target.db.close()
