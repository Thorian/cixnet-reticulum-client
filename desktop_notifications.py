"""Native desktop alerts for committed incoming messages."""

import logging
import queue
import shutil
import subprocess
import sys
import threading


class DesktopNotifications:
    def __init__(self, open_conversation):
        self.open_conversation = open_conversation
        self.pending = queue.Queue(maxsize=64)
        self.worker = threading.Thread(target=self._run, daemon=True)
        self.worker.start()

    def received(self, owner, peer, message):
        try:
            self.pending.put_nowait((owner, peer, message))
        except queue.Full:
            logging.warning("Desktop notification queue is full")

    def close(self):
        # Shutdown must not wait for a slow or unavailable desktop session.
        try:
            self.pending.put_nowait(None)
        except queue.Full:
            self.pending.get_nowait()
            self.pending.put_nowait(None)

    def _run(self):
        try:
            show = self._windows() if sys.platform == "win32" else self._linux()
        except Exception:
            logging.exception("Desktop notifications could not start")
            return
        while True:
            item = self.pending.get()
            if item is None:
                return
            try:
                show(*item)
            except Exception:
                logging.exception("Desktop message notification failed")

    def _windows(self):
        from windows_toasts import InteractableWindowsToaster, Toast
        from windows_toasts.register_hkey_aumid import register_hkey

        app_id = "ciXnet.ReticulumClient"
        register_hkey(app_id, "ciXnet")
        toaster = InteractableWindowsToaster("ciXnet", notifierAUMID=app_id)

        def show(owner, peer, message):
            toast = Toast(text_fields=["ciXnet", "New message received"])
            toast.tag = message[:16]
            toast.group = owner[:16]
            toast.on_activated = lambda event: self.open_conversation(owner, peer)
            toast.on_failed = lambda event: logging.error(
                "Windows rejected a message notification: %s", event
            )
            toaster.show_toast(toast)

        return show

    @staticmethod
    def _linux():
        command = shutil.which("notify-send")
        if not command:
            raise RuntimeError("Install libnotify-bin to enable Linux message notifications")

        def show(owner, peer, message):
            subprocess.run(
                [command, "--app-name=ciXnet", "--icon=mail-unread",
                 "--urgency=normal", "--", "ciXnet", "New message received"],
                check=True, timeout=10, stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

        return show
