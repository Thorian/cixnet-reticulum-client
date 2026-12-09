import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import RNS

from link_timing import connection_timeout


class LinkTimingTests(unittest.TestCase):
    def test_long_route_keeps_upstream_establishment_budget(self):
        link = SimpleNamespace(establishment_timeout=114, stamp_cost=None)
        self.assertEqual(connection_timeout(link), 119)

    def test_stamp_work_is_added_before_handshake(self):
        link = SimpleNamespace(
            establishment_timeout=60, stamp_cost=12, stamp_status=None
        )
        with (
            patch.object(RNS.Transport, "STAMP_LRS", True),
            patch.object(RNS.Transport, "LINK_STAMP_TIMEOUT", 15),
        ):
            self.assertEqual(connection_timeout(link), 80)
            link.stamp_status = True
            self.assertEqual(connection_timeout(link), 65)

    def test_short_or_invalid_timeout_keeps_minimum(self):
        for timeout in (1, None, float("nan"), -1):
            self.assertEqual(
                connection_timeout(SimpleNamespace(establishment_timeout=timeout)), 45
            )
