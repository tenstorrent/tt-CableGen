#!/usr/bin/env python3
"""Stand-in for a host site (e.g. SCM) that embeds the viewer, for manual and browser tests.

  /            -> host.html (a mock "summary page" with the viewer in an iframe)
  /api/*       -> the host's own API   (SCM_URL,    default http://127.0.0.1:8190)
  /cablegen/*  -> the viewer           (VIEWER_URL, default http://127.0.0.1:5002), prefix stripped
                  and sent as X-Forwarded-Prefix, like a real reverse-proxy gate would.

Pure stdlib. Usage: python3 proxy.py [port]   (default 5004, loopback only)
"""
import http.client
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
SCM = urllib.parse.urlparse(os.environ.get("SCM_URL", "http://127.0.0.1:8190"))
VIEWER = urllib.parse.urlparse(os.environ.get("VIEWER_URL", "http://127.0.0.1:5002"))
PASS_BACK = ("content-type", "cache-control", "content-security-policy", "x-frame-options", "content-disposition")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("proxy: " + fmt % args + "\n")

    def _forward(self, upstream, path, extra=None):
        body = None
        if self.headers.get("Content-Length"):
            body = self.rfile.read(int(self.headers["Content-Length"]))
        headers = {k: v for k, v in self.headers.items() if k.lower() in ("content-type", "accept")}
        headers.update(extra or {})
        conn = http.client.HTTPConnection(upstream.hostname, upstream.port, timeout=60)
        try:
            conn.request(self.command, path, body=body, headers=headers)
            resp = conn.getresponse()
            data = resp.read()
        except OSError as e:
            self.send_error(502, f"upstream unreachable: {e}")
            return
        finally:
            conn.close()
        self.send_response(resp.status)
        for name, value in resp.getheaders():
            if name.lower() in PASS_BACK:
                self.send_header(name, value)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _route(self):
        path = self.path
        if path in ("/", "/index.html") or path.startswith("/?"):
            with open(os.path.join(HERE, "host.html"), "rb") as f:
                page = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)
        elif path.startswith("/api/"):
            self._forward(SCM, path)
        elif path == "/cablegen" or path.startswith("/cablegen/"):
            self._forward(VIEWER, path[len("/cablegen"):] or "/", {"X-Forwarded-Prefix": "/cablegen"})
        else:
            self.send_error(404)

    do_GET = do_POST = _route


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5004
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
