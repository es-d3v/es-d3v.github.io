"""Write gallery/index.json, the saved list of every gallery photo, from the folders as they are.

js/gallery.js asks GitHub for the folder list when a page opens and falls back on this list when GitHub refuses (busy
shared networks), so it must follow every photo added, renamed or removed. Run by the "Rebuild pages" action after a
gallery change in the site admin; by hand after changing the folders. Usage: python tools/gallery_index.py
"""
import io
import json
import os

SITE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(SITE, "gallery", "index.json")
paths = sorted(os.path.relpath(os.path.join(d, f), SITE).replace(os.sep, "/") for d, _, fs in os.walk(os.path.join(SITE, "gallery")) for f in fs
               if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".avif")))
old = open(OUT, "rb").read() if os.path.exists(OUT) else b""
nl = "\r\n" if b"\r\n" in old else "\n"                  # keep the file's own line endings and final newline
io.open(OUT, "w", encoding="utf-8", newline=nl).write(json.dumps({"paths": paths}, indent=0) + ("\n" if old.endswith(b"\n") else ""))
print(len(paths), "gallery files listed")
