"""Expose stamp work and transfer progress without changing LXMF delivery state."""

import math


def track_stamp_work(message):
    """Track the actual calls that do recipient or propagation stamp work."""
    message.cixnet_stamp_work = False
    for name in ("get_stamp", "get_propagation_stamp"):
        original = getattr(message, name)

        def generate(*args, _original=original, **kwargs):
            message.cixnet_stamp_work = True
            try:
                return _original(*args, **kwargs)
            finally:
                message.cixnet_stamp_work = False

        setattr(message, name, generate)


def batch_progress(batch):
    """Stamp work is indeterminate; LXMF transfer progress is a fraction."""
    if not batch or batch.get("done"):
        return None
    messages = [message for _, message in batch.get("routes", {}).values()]
    if any(
        getattr(message, "cixnet_stamp_work", False) is True for message in messages
    ):
        return {"phase": "stamping"}
    values = [getattr(message, "progress", 0) for message in messages]
    values = [v for v in values if type(v) in (int, float) and math.isfinite(v)]
    return {
        "phase": "sending",
        "percent": round(max(0, min(1, max(values, default=0))) * 100),
    }
