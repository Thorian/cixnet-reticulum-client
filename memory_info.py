"""On-demand cache counts; no sampling thread or allocation tracing."""

import sys
import threading
from pathlib import Path


def receiver_threads():
    """Match Python jobs to Android thread counters without recording local variables."""
    frames = sys._current_frames()
    result = []
    for thread in threading.enumerate():
        frame = frames.get(thread.ident)
        stack = []
        while frame is not None and len(stack) < 12:
            stack.append(
                f"{Path(frame.f_code.co_filename).name}:{frame.f_lineno}:{frame.f_code.co_name}"
            )
            frame = frame.f_back
        result.append({"id": thread.native_id, "name": thread.name, "stack": stack})
    return result


def memory_info(app):
    from thread_activity import snapshot

    with app.network.lock:
        discovery = len(app.network.announces)
    with app.web.lock:
        clients = [gateway.client for gateway, _ in app.web.gateways.values()]
        bridge = app.web.external_bridge
    if bridge:
        with bridge.lock:
            clients += list(bridge.clients.values())
            active = sum(bridge.active.values())
    else:
        active = 0
    bodies = {}
    for client in clients:
        # Micron transfers use the browser job buffers counted below.
        if not hasattr(client, "sources"):
            continue
        with client.lock:
            for body in list(client.sources.values()) + [
                v[1] for v in client.source_versions.values()
            ]:
                if body is not None:
                    bodies[id(body)] = body
    with app.browser.lock:
        jobs = list(app.browser.jobs.values())
        downloads = sum(len(job.get("file_data") or b"") for job in jobs)
        links = len(app.browser.links)
    rss = None
    try:
        for line in Path("/proc/self/status").read_text().splitlines():
            if line.startswith("VmRSS:"):
                rss = int(line.split()[1]) * 1024
                break
    except OSError:
        pass
    return {
        "discovered": discovery,
        "source_bytes": sum(map(len, bodies.values())),
        "site_connections": len(clients),
        "active_bridge_requests": active,
        "native_links": links,
        "browser_jobs": len(jobs),
        "download_bytes": downloads,
        "receiver_rss": rss,
        "threads": receiver_threads(),
        "thread_activity": snapshot(),
    }
