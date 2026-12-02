"""Local preview server that answers byte-range requests, as GitHub Pages does.

`python -m http.server` ignores Range, and without it a browser cannot skip to a point in a video.
It also tells the browser to re-check every file, so an edited file is never served stale from its cache.
Usage: python site/tools/serve.py 8123 site
"""
import http.server
import os
import re
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    span = None

    def send_head(self):
        self.span = None
        rng = self.headers.get("Range")
        path = self.translate_path(self.path)
        m = re.match(r"bytes=(\d*)-(\d*)$", rng.strip()) if rng else None
        if not m or not (m.group(1) or m.group(2)) or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        if m.group(1):
            start, end = int(m.group(1)), int(m.group(2)) if m.group(2) else size - 1
        else:                                             # "bytes=-500": the last 500 bytes
            start, end = max(0, size - int(m.group(2))), size - 1
        end = min(end, size - 1)
        if start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return None
        f = open(path, "rb")
        f.seek(start)
        self.span = end - start + 1
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(self.span))
        self.end_headers()
        return f

    def copyfile(self, source, outputfile):
        if self.span is None:
            return super().copyfile(source, outputfile)
        left = self.span
        while left > 0:
            block = source.read(min(65536, left))
            if not block:
                break
            outputfile.write(block)
            left -= len(block)

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):   # a browser dropping a video request part-way is normal
            super().handle_error(request, client_address)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    root = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else ".")
    Handler.extensions_map = {**Handler.extensions_map, ".webmanifest": "application/manifest+json", ".mp4": "video/mp4", ".webp": "image/webp"}
    with Server(("127.0.0.1", port), lambda *a, **k: Handler(*a, directory=root, **k)) as srv:
        print(f"serving {root} at http://localhost:{port}/")
        srv.serve_forever()
