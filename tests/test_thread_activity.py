import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import thread_activity as activity


class ThreadActivityTests(unittest.TestCase):
    def tearDown(self):
        activity._stop()

    def test_counts_targets_without_recording_arguments(self):
        def job(value):
            pass

        activity.start()
        threading.Thread(target=job, args=("private value",))
        result = activity.snapshot()
        self.assertEqual(sum(result["created"].values()), 1)
        self.assertIn("job", str(result["created"]))
        self.assertNotIn("private value", str(result))

    def test_expiration_restores_constructor_and_keeps_threads_working(self):
        original = threading.Thread.__init__
        with patch.object(activity.time, "monotonic", return_value=100):
            activity.start()
        with patch.object(activity.time, "monotonic", return_value=161):
            ran = threading.Event()
            thread = threading.Thread(target=ran.set)
            thread.start()
            thread.join(timeout=2)
            self.assertTrue(ran.is_set())
            self.assertFalse(activity.snapshot()["active"])
        self.assertIs(threading.Thread.__init__, original)
