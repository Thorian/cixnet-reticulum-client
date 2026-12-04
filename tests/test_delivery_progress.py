"""Outgoing work indicators reflect active computation and bounded transfer state."""

import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from delivery_progress import batch_progress, track_stamp_work


class DeliveryProgressTests(unittest.TestCase):
    def test_stamp_work_is_visible_during_generation_and_cleared_on_failure(self):
        message = SimpleNamespace(progress=0)

        def generate():
            self.assertEqual(batch_progress(batch), {"phase": "stamping"})
            raise RuntimeError("Stopped")

        message.get_stamp = generate
        message.get_propagation_stamp = generate
        track_stamp_work(message)
        batch = {"routes": {"direct": (None, message)}}
        for method in (message.get_stamp, message.get_propagation_stamp):
            with self.assertRaises(RuntimeError):
                method()
            self.assertFalse(message.cixnet_stamp_work)
        message.progress = 0.42
        self.assertEqual(batch_progress(batch), {"phase": "sending", "percent": 42})
        batch["done"] = True
        self.assertIsNone(batch_progress(batch))
