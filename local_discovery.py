"""Android Wi-Fi discovery windows; existing peers keep their multicast link."""

import time


def validate_schedule(value):
    if not isinstance(value, dict):
        raise ValueError("Invalid local discovery schedule")
    mode = value.get("mode", "automatic")
    scan = value.get("scanMinutes", 5)
    retry = value.get("retryMinutes", 60)
    if mode not in ("automatic", "always"):
        raise ValueError("Invalid local discovery mode")
    if type(scan) is not int or not 1 <= scan <= 60:
        raise ValueError("Discovery scans must last 1–60 minutes")
    if type(retry) is not int or not 5 <= retry <= 1440:
        raise ValueError("Discovery retry interval must be 5–1440 minutes")
    return dict(mode=mode, scanMinutes=scan, retryMinutes=retry)


class LocalDiscovery:
    def __init__(self, profiles, network, native, clock=time.monotonic):
        self.profiles, self.network, self.native = profiles, network, native
        self.clock = clock
        self.checked = float("-inf")
        self.window = self.next_scan = 0
        self.previous = None
        self.had_peers = False
        self.requested = False

    def scan(self):
        self.requested = True
        self.checked = float("-inf")

    def tick(self):
        now = self.clock()
        if now - self.checked < 5:
            return
        self.checked = now
        settings = self.profiles.read()["settings"]
        schedule = validate_schedule(settings.get("discoverySchedule", {}))
        wifi = str(self.native.wifiNetwork())
        enabled = bool(
            settings.get("localDiscovery", True) and self.network.local_enabled and wifi
        )
        signature = (enabled, wifi, tuple(schedule.values()))
        if enabled and (self.previous is None or self.previous[:2] != signature[:2]):
            self.network.connection_activity()
        peers = any(
            item.get("type") == "AutoInterface" and item.get("peers", 0)
            for item in self.network.snapshot["interfaces"]
        )
        if (
            signature != self.previous
            or self.requested
            or now >= self.next_scan
            or (self.had_peers and not peers)
        ):
            self.window = now + schedule["scanMinutes"] * 60
            self.next_scan = self.window + schedule["retryMinutes"] * 60
        self.previous, self.had_peers, self.requested = signature, peers, False
        active = enabled and (
            schedule["mode"] == "always" or peers or now < self.window
        )
        from android_network import set_discovery_active

        set_discovery_active(active)
        self.native.discoveryMulticast(active)
