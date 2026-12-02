"""Local helper for rendering banners.

Serves this folder at http://127.0.0.1:8770 and accepts
POST /save?name=<file>.png with a data-URL body, saving the image to out/.

Run:  python3 banners/serve.py
"""
import base64
import os
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out")
os.makedirs(OUT, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def do_POST(self):
        url = urlparse(self.path)
        if url.path != "/save":
            self.send_error(404)
            return
        name = parse_qs(url.query).get("name", ["banner.png"])[0]
        if not re.fullmatch(r"[a-z0-9_-]+\.png", name):
            self.send_error(400, "bad name")
            return
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        data = base64.b64decode(body.split(",", 1)[1] if "," in body else body)
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")
        print("saved", name, len(data), "bytes", flush=True)


ThreadingHTTPServer(("127.0.0.1", 8770), Handler).serve_forever()
