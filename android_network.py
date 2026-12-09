"""Keep LAN discovery off Android cellular data interfaces."""

CELLULAR_PREFIXES = ("rmnet", "r_rmnet", "ccmni", "pdp", "v4-rmnet")


def exclude_cellular_discovery():
    from RNS.Interfaces import netinfo
    from RNS.Interfaces.AutoInterface import AutoInterface

    ignored = set(AutoInterface.ANDROID_IGNORE_IFS)
    ignored.update(
        name for name in netinfo.interfaces() if name.startswith(CELLULAR_PREFIXES)
    )
    # Reticulum still honors an explicit devices allow-list configured by the user.
    AutoInterface.ANDROID_IGNORE_IFS = sorted(ignored)


_discovery_active = True


def set_discovery_active(active):
    global _discovery_active
    _discovery_active = active


def schedule_peer_announces():
    """Keep upstream peering intact while silencing scans outside their window."""
    from RNS.Interfaces.AutoInterface import AutoInterface

    original = AutoInterface.peer_announce

    def peer_announce(interface, ifname):
        if _discovery_active or not ifname.startswith(("wlan", "wifi", "p2p")):
            return original(interface, ifname)

    AutoInterface.peer_announce = peer_announce
