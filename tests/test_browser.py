"""NomadNet addressing and persistent, per-identity bookmarks."""

import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_core  # noqa: F401 - dependency source configuration

from nomad_browser import NomadBrowser, resolve_url
from profiles import ProfileStore

NODE = "a" * 32


class BrowserTests(unittest.TestCase):
    def test_separate_external_sites_do_not_cancel_each_other_or_ui_navigation(self):
        with tempfile.TemporaryDirectory() as directory:
            profiles = ProfileStore(directory)
            owner = profiles.create("Parallel browser")["id"]
            browser = NomadBrowser(profiles, Mock())
            with patch("nomad_browser.threading.Thread"):
                first = browser.open(
                    owner, NODE + ":/page/index.mu", session="external:first"
                )["id"]
                second = browser.open(
                    owner, NODE + ":/page/index.mu", session="external:second"
                )["id"]
                previous_ui = browser.open(owner, NODE + ":/page/index.mu")["id"]
                browser.open(owner, NODE + ":/page/next.mu")
            self.assertEqual(browser.jobs[first]["phase"], "finding_path")
            self.assertEqual(browser.jobs[second]["phase"], "finding_path")
            self.assertEqual(browser.jobs[previous_ui]["phase"], "cancelled")
            browser.db.close()

    def test_cancellation_releases_page_and_download_buffers(self):
        job = dict(
            stop=threading.Event(),
            phase="done",
            link=None,
            source="page",
            frame="html",
            file_data=b"image",
        )
        NomadBrowser._cancel(None, job)
        self.assertTrue(job["stop"].is_set())
        self.assertEqual(job["phase"], "cancelled")
        for field in ("source", "frame", "file_data", "link"):
            self.assertIsNone(job[field])

    def test_cancelling_a_shared_request_preserves_the_other_tab(self):
        browser = NomadBrowser.__new__(NomadBrowser)
        link = Mock()
        first = dict(stop=threading.Event(), phase="requesting", link=link)
        second = dict(stop=threading.Event(), phase="receiving", link=link)
        browser.jobs = {"first": first, "second": second}
        browser._cancel(first)
        link.teardown.assert_not_called()
        self.assertEqual(second["phase"], "receiving")
        browser._cancel(second)
        link.teardown.assert_called_once()

    def test_releasing_completed_page_preserves_cached_link(self):
        browser = NomadBrowser.__new__(NomadBrowser)
        link = Mock()
        job = dict(stop=threading.Event(), phase="done", link=link)
        browser.jobs = {"page": job}
        browser._cancel(job)
        link.teardown.assert_not_called()

    def test_late_progress_cannot_reopen_a_finished_request(self):
        browser = NomadBrowser.__new__(NomadBrowser)
        browser.lock = threading.RLock()
        for phase in ("done", "error"):
            job = dict(phase=phase, stop=threading.Event(), progress=1)
            browser._update(job, phase="receiving", progress=0.8)
            self.assertEqual(job["phase"], phase)
            self.assertEqual(job["progress"], 1)

    def test_failed_request_closes_idle_link_but_preserves_shared_request(self):
        for shared in (False, True):
            with self.subTest(shared=shared):
                browser = NomadBrowser.__new__(NomadBrowser)
                browser.lock = threading.RLock()
                link = Mock()
                browser.jobs = (
                    {"other": {"link": link, "phase": "requesting"}} if shared else {}
                )
                job = {"url": NODE + ":/page/index.mu", "phase": "requesting"}
                browser._open_web_page = Mock(return_value=False)
                browser._connect_node = Mock(return_value=link)
                browser._update = lambda job, **fields: job.update(fields)
                browser._wait = Mock(return_value=True)

                def fail_request(path, **callbacks):
                    callbacks["failed_callback"](Mock())
                    return Mock()

                link.request.side_effect = fail_request
                browser._fetch(job, None, False)
                self.assertEqual(job["phase"], "error")
                if shared:
                    link.teardown.assert_not_called()
                else:
                    link.teardown.assert_called_once()

    def test_failed_connection_closes_the_allocated_link(self):
        browser = NomadBrowser.__new__(NomadBrowser)
        browser.jobs = {}
        browser.lock = threading.RLock()
        browser._open_web_page = Mock(return_value=False)
        browser._update = Mock()
        link = Mock()
        job = {"url": NODE + ":/page/index.mu"}

        def fail_after_allocation(*args):
            job["link"] = link
            raise ValueError("The node closed the connection")

        browser._connect_node = Mock(side_effect=fail_after_allocation)
        browser._fetch(job, None, False)
        link.teardown.assert_called_once()
        browser._update.assert_called_once_with(
            job, phase="error", error="The node closed the connection"
        )

    def test_native_addresses_and_relative_paths(self):
        self.assertEqual(resolve_url(NODE), NODE + ":/page/index.mu")
        self.assertEqual(resolve_url("nomadnet://" + NODE), NODE + ":/page/index.mu")
        self.assertEqual(
            resolve_url("nomadnet://" + NODE + "/"), NODE + ":/page/index.mu"
        )
        self.assertEqual(
            resolve_url("nomadnet://" + NODE + "/page/start.mu#top"),
            NODE + ":/page/start.mu",
        )
        self.assertEqual(
            resolve_url("nnn@" + NODE + ":/page/start.mu"), NODE + ":/page/start.mu"
        )
        self.assertEqual(
            resolve_url("../next.mu#section", NODE + ":/page/sub/start.mu"),
            NODE + ":/page/next.mu",
        )
        for value in (
            "https://example.com/",
            "javascript:alert(1)",
            "<script>",
            NODE + ":/identity",
            NODE + ":/page/../../secret.mu",
            NODE + ":/page/test\n.mu",
            "nomadnet://" + NODE + "/page/start.mu?query=1",
            "nomadnet://" + NODE + "/identity",
            "nomadnet://user@" + NODE,
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                resolve_url(value)

    def test_identity_choice_is_per_node_and_survives_restart(self):
        with tempfile.TemporaryDirectory() as directory:
            profiles = ProfileStore(directory)
            first, second = profiles.create("First"), profiles.create("Second")
            browser = NomadBrowser(profiles)
            page = NODE + ":/page/start.mu"
            browser.page_identity(first["id"], page, True)
            self.assertTrue(
                browser.page_identity(first["id"], ":/page/start.mu", base=page)[
                    "identify"
                ]
            )
            self.assertTrue(
                browser.page_identity(first["id"], NODE + ":/page/other.mu")["identify"]
            )
            self.assertFalse(browser.page_identity(second["id"], page)["identify"])
            self.assertFalse(browser.page_identity(first["id"], "b" * 32)["identify"])
            browser.db.close()
            browser = NomadBrowser(profiles)
            self.assertTrue(browser.page_identity(first["id"], page)["identify"])
            browser.page_identity(first["id"], page, False)
            self.assertFalse(browser.page_identity(first["id"], page)["identify"])
            browser.db.close()

    def test_legacy_page_choice_applies_to_the_node(self):
        with tempfile.TemporaryDirectory() as directory:
            profiles = ProfileStore(directory)
            owner = profiles.create("Legacy")["id"]
            browser = NomadBrowser(profiles)
            browser.db.execute(
                "INSERT INTO page_identity VALUES (?, ?, ?)",
                (owner, NODE + ":/page/start.mu", 1),
            )
            browser.db.commit()
            self.assertTrue(
                browser.page_identity(owner, NODE + ":/page/next.mu")["identify"]
            )
            browser.db.close()

    def test_html_node_choice_covers_paths_queries_and_dns_aliases(self):
        from types import SimpleNamespace

        with tempfile.TemporaryDirectory() as directory:
            profiles = ProfileStore(directory)
            owner = profiles.create("HTML")["id"]
            web = SimpleNamespace(
                canonical=lambda owner, url: url.replace("home.cix", NODE)
            )
            browser = NomadBrowser(profiles, web)
            browser.page_identity(owner, "nomadpl://home.cix/start", True)
            self.assertTrue(
                browser.page_identity(owner, "nomadpl://" + NODE + "/next?x=2")[
                    "identify"
                ]
            )
            self.assertFalse(
                browser.page_identity(owner, "nomadpl://" + "b" * 32 + "/")["identify"]
            )
            browser.page_identity(owner, "nomadpl://" + NODE + "/next", False)
            self.assertFalse(
                browser.page_identity(owner, "nomadpl://home.cix/start")["identify"]
            )
            browser.db.close()

    def test_bookmarks_survive_restart_and_remain_per_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            profiles = ProfileStore(directory)
            first, second = profiles.create("First"), profiles.create("Second")
            browser = NomadBrowser(profiles)
            browser.bookmark(first["id"], NODE, "Saved site")
            attack = "Saved'); DROP TABLE bookmarks; --"
            browser.bookmark(first["id"], NODE, attack)
            self.assertEqual(browser.bookmarks(first["id"])[0]["name"], attack)
            browser.bookmark(first["id"], NODE, "Saved site")
            browser.db.close()
            reopened = NomadBrowser(profiles)
            self.assertEqual(
                reopened.bookmarks(first["id"]),
                [{"url": NODE + ":/page/index.mu", "name": "Saved site"}],
            )
            self.assertEqual(reopened.bookmarks(second["id"]), [])
            reopened.bookmark(first["id"], NODE, "Saved site", remove=True)
            self.assertEqual(reopened.bookmarks(first["id"]), [])
            reopened.db.close()


class AnnounceDecodingTests(unittest.TestCase):
    def test_binary_metadata_is_not_lossy_utf8(self):
        import RNS.vendor.umsgpack as msgpack

        from network import readable_announce

        self.assertEqual(readable_announce(b"Community"), "Community")
        decoded = readable_announce(msgpack.packb({"name": "DNS", "version": 1}))
        self.assertIn('"name": "DNS"', decoded)
        self.assertNotIn("\ufffd", decoded)
        self.assertIn("Binary announce", readable_announce(b"\xff\x00\x01"))
