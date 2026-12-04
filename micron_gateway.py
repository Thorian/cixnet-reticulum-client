"""Loopback Micron pages rendered with the client's own browser assets."""

import base64
import json
import threading
import time
from urllib.parse import urlsplit

from nomadpl.gateway import Gateway
from nomadpl.http import Limits, Response

ASSETS = {
    "micron.js",
    "micron-anchors.js",
    "micron-partials.js",
    "micron-external.js",
    "style.css",
}
SHELL = b"""<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NomadNet - ciXnet</title><link rel="stylesheet" href="/_cixnet/style.css">
<script type="module" src="/_cixnet/micron-external.js"></script></head>
<body style="display:block;overflow:auto"><p id="status" role="status">Loading page...</p>
<main id="page" class="micron-document" style="min-height:100vh;overflow:visible"></main></body></html>"""
POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src blob:; connect-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'"


class MicronClient:
    """Expose only page transfers; private client APIs remain on their own origin."""

    def __init__(self, web, owner, destination, identify):
        self.web, self.owner = web, owner
        self.destination, self.identify = destination, identify
        self.closed = threading.Event()
        self.lock = threading.Lock()
        self.job = None

    def close(self):
        """Revoke a bridge and cancel its pending native transfer."""
        self.closed.set()
        if self.job:
            self.web.native.cancel(self.owner, self.job)

    def request(self, request):
        """Serve bundled assets or a bounded, origin-checked page request."""
        if self.closed.is_set():
            raise ConnectionError("This browser bridge was closed")
        path = urlsplit(request.target).path
        if request.method == "GET":
            if path.startswith("/_cixnet/"):
                name = path.removeprefix("/_cixnet/")
                if name not in ASSETS:
                    return Response.text(404, "Not found")
                mime = "text/css" if name.endswith(".css") else "text/javascript"
                return self.response((self.web.ui_root / name).read_bytes(), mime)
            return self.response(SHELL, "text/html; charset=utf-8")
        if request.method != "POST" or path != "/_cixnet/page":
            return Response.text(405, "Method not supported")
        if not any(
            k.lower() == "content-type" and v == "application/json"
            for k, v in request.headers
        ):
            return Response.text(415, "Expected JSON")
        data = json.loads(request.body)
        if not isinstance(data, dict):
            raise ValueError("Expected a page request")
        with self.lock:
            result = self.transfer(data)
        return self.response(json.dumps(result).encode(), "application/json")

    @staticmethod
    def response(body, mime):
        """Keep remote Micron text separate from executable bundled assets."""
        return Response(
            200,
            [
                ("Content-Type", mime),
                ("Cache-Control", "no-store"),
                ("X-Content-Type-Options", "nosniff"),
                ("Content-Security-Policy", POLICY),
            ],
            body,
        )

    def transfer(self, data):
        """Use the normal native worker and always release its response buffers."""
        if self.closed.is_set():
            raise ConnectionError("This browser bridge was closed")
        browser = self.web.native
        base = self.destination + ":/page/index.mu"
        url = browser._validate_url(data.get("url"), data.get("base") or base)
        if url.split(":", 1)[0] != self.destination:
            return {
                "redirect": self.web.external(self.owner, url, self.identify)["url"]
            }
        job = browser.open(
            self.owner, url, data=data.get("data"), identify=self.identify
        )
        self.job = job["id"]
        try:
            deadline = time.monotonic() + 130
            while not self.closed.is_set() and time.monotonic() < deadline:
                result = browser.status(self.owner, self.job)
                if result["phase"] == "done":
                    if result["download"]:
                        name, content = browser.download(self.owner, self.job)
                        return {
                            "name": name,
                            "bytes": base64.b64encode(content).decode(),
                        }
                    return {"url": result["url"], "source": result["source"]}
                if result["phase"] in ("error", "cancelled"):
                    raise ValueError(result.get("error") or "Request cancelled")
                self.closed.wait(0.1)
            raise TimeoutError("Page request timed out")
        finally:
            browser.cancel(self.owner, job["id"])
            self.job = None


def open_micron(web, owner, canonical, name, identify):
    """Reuse an isolated native origin until the identity is locked."""
    destination, path = canonical.split(":", 1)
    key = (owner, "micron:" + destination, identify)
    with web.lock:
        if key not in web.gateways:
            if len(web.gateways) >= 16:
                raise ValueError(
                    "Maximum 16 open sites; close the identity to release them"
                )
            import secrets

            host = (
                name + "." + secrets.token_hex(16) + ".localhost"
                if identify
                else name + ".localhost"
            )
            client = MicronClient(web, owner, destination, identify)
            gateway = Gateway(
                ("127.0.0.1", 0),
                client,
                canonical_host=host,
                limits=Limits(
                    request_body=128 * 1024, response_body=16 * 1024 * 1024, timeout=140
                ),
            )
            threading.Thread(target=gateway.serve_forever, daemon=True).start()
            web.gateways[key] = gateway, host
        gateway, host = web.gateways[key]
        return {"url": f"http://{host}:{gateway.server_address[1]}{path}"}
