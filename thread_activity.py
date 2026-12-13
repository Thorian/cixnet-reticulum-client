"""Short, explicitly requested thread-creation measurements."""

import threading
import time
from collections import Counter

_lock = threading.RLock()
_original = None
_started = 0
_deadline = 0
_counts = Counter()


def _record(self, *args, **kwargs):
    with _lock:
        original = _original
        if time.monotonic() >= _deadline:
            _stop()
        else:
            target = kwargs.get("target", args[1] if len(args) > 1 else None)
            code = getattr(target, "__code__", None)
            label = (
                f"{target.__module__}.{target.__qualname__}:{code.co_firstlineno}"
                if code
                else type(target).__name__
            )
            if label not in _counts and len(_counts) >= 64:
                label = "other"
            _counts[label] += 1
    original(self, *args, **kwargs)


def _stop():
    if threading.Thread.__init__ is _record:
        threading.Thread.__init__ = _original


def start():
    global _original, _started, _deadline
    with _lock:
        if threading.Thread.__init__ is _record:
            return
        _counts.clear()
        _started = time.monotonic()
        _deadline = _started + 60
        _original = threading.Thread.__init__
        threading.Thread.__init__ = _record


def snapshot():
    with _lock:
        now = time.monotonic()
        if now >= _deadline:
            _stop()
        return {
            "active": threading.Thread.__init__ is _record,
            "seconds": min(60, now - _started) if _started else 0,
            "created": dict(_counts),
        }
