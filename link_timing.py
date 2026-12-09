"""Allow Reticulum's route-dependent handshake and stamp generation budgets."""

import math

import RNS


def connection_timeout(link):
    timeout = getattr(link, "establishment_timeout", 0)
    if type(timeout) not in (int, float) or not math.isfinite(timeout) or timeout < 0:
        timeout = 0
    cost = getattr(link, "stamp_cost", None)
    stamping = type(cost) in (int, float) and cost > 0 and RNS.Transport.STAMP_LRS
    if stamping and getattr(link, "stamp_status", None) is not True:
        timeout += RNS.Transport.LINK_STAMP_TIMEOUT
    return max(45, timeout + 5)
