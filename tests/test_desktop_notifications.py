"""Desktop adapters use native alerts without exposing message content."""

import sys
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from desktop_notifications import DesktopNotifications


class DesktopNotificationTests(unittest.TestCase):
    def test_windows_registers_cixnet_and_opens_the_correct_conversation(self):
        toaster = Mock()
        register = Mock()
        windows = SimpleNamespace(
            InteractableWindowsToaster=Mock(return_value=toaster),
            Toast=lambda **kwargs: SimpleNamespace(**kwargs),
        )
        notifications = DesktopNotifications.__new__(DesktopNotifications)
        notifications.open_conversation = Mock()
        with patch.dict(sys.modules, {
            "windows_toasts": windows,
            "windows_toasts.register_hkey_aumid": SimpleNamespace(register_hkey=register),
        }):
            show = notifications._windows()
            show("a" * 32, "b" * 32, "c" * 64)
        register.assert_called_once_with("ciXnet.ReticulumClient", "ciXnet")
        toast = toaster.show_toast.call_args.args[0]
        self.assertEqual(toast.text_fields, ["ciXnet", "New message received"])
        toast.on_activated(None)
        notifications.open_conversation.assert_called_once_with("a" * 32, "b" * 32)

    @patch("desktop_notifications.subprocess.run")
    @patch("desktop_notifications.shutil.which", return_value="/usr/bin/notify-send")
    def test_linux_uses_notification_service_without_a_shell(self, which, run):
        DesktopNotifications._linux()("owner", "peer", "message")
        args, kwargs = run.call_args
        self.assertEqual(args[0][0], "/usr/bin/notify-send")
        self.assertIn("--app-name=ciXnet", args[0])
        self.assertEqual(args[0][-1], "New message received")
        self.assertNotIn("shell", kwargs)
        self.assertEqual(kwargs["timeout"], 10)

    @patch("desktop_notifications.shutil.which", return_value=None)
    def test_linux_reports_missing_notification_tool(self, which):
        with self.assertRaisesRegex(RuntimeError, "libnotify-bin"):
            DesktopNotifications._linux()


if __name__ == "__main__":
    unittest.main()
