"""Turn photos uploaded in the site admin into the files the pages use, then remove the uploads.

The admin puts each photo, as a JPEG no bigger than needed, under admin-uploads/ and lists what it is for in
admin-uploads/jobs.json:
  {"kind": "photo",   "name": "h-bath", "file": "admin-uploads/<id>.jpg"}
        a home's strip photo replaced: img/photos/<name>-<width>.webp at the widths in img/photos/manifest.json
        (only widths the upload is big enough for), and its size in the manifest updated
  {"kind": "gallery", "dest": "gallery/<home>/<category>/<NN-caption>.webp", "file": "admin-uploads/<id>.jpg"}
        a gallery photo added: 1400 px on its long side, and its small copy in gallery/<home>/_thumbs/
The same settings as tools/build_images.py and tools/build_gallery.py, without the colour treatment (the owner's
photo is used as it is). Runs in the "Rebuild pages" action; needs Pillow. Usage: python tools/apply_uploads.py
"""
import io
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.normpath(os.path.join(HERE, ".."))
UP = os.path.join(SITE, "admin-uploads")
MANIFEST = os.path.join(SITE, "img", "photos", "manifest.json")
LONG, THUMB = 1400, 480                                    # as tools/build_gallery.py
GALLERY = re.compile(r"^gallery/(heritage|crater|beans|shared)/(exterior|living|bedrooms|bathrooms|dining|outdoors|pool)/[a-z0-9][a-z0-9-]*\.webp$")
NAME = re.compile(r"^[a-z0-9-]+$")


def opened(rel):
    if not re.match(r"^admin-uploads/[A-Za-z0-9_-]+\.jpg$", rel):
        sys.exit(f"not an upload: {rel}")
    im = Image.open(os.path.join(SITE, rel))
    return ImageOps.exif_transpose(im).convert("RGB")


def write_json(path, value, indent):
    """Keep the file's own line endings (the developer's Windows tools write CRLF)."""
    old = open(path, "rb").read()
    nl = "\r\n" if b"\r\n" in old else "\n"
    io.open(path, "w", encoding="utf-8", newline=nl).write(json.dumps(value, ensure_ascii=False, indent=indent) + ("\n" if old.endswith(b"\n") else ""))


def photo(job, man):
    name = job["name"]
    if not NAME.match(name) or name not in man:
        sys.exit(f"no photo called {name!r} in the manifest")
    im = opened(job["file"])
    old = man[name]["widths"]
    widths = [w for w in old if w <= im.width] or [min(old)]
    for w in widths:
        out = im if w == im.width else im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
        out.save(os.path.join(SITE, "img", "photos", f"{name}-{w}.webp"), quality=80, method=6)
    for w in set(old) - set(widths):                        # sizes the new photo is too small for: no stale copy left
        p = os.path.join(SITE, "img", "photos", f"{name}-{w}.webp")
        if os.path.exists(p):
            os.remove(p)
    big = max(widths)
    man[name].update({"frame": "admin upload", "w": big, "h": round(big * im.height / im.width), "widths": widths})
    print(f"photo {name}: {widths} from {im.width} x {im.height}")


def gallery(job):
    dest = job["dest"]
    m = GALLERY.match(dest)
    if not m:
        sys.exit(f"not a gallery place: {dest}")
    home, cat = m.group(1), m.group(2)
    im = opened(job["file"])
    for size, sub, q, fname in ((LONG, cat, 78, os.path.basename(dest)), (THUMB, "_thumbs", 70, f"{cat}--{os.path.basename(dest)}")):
        k = min(1, size / max(im.size))
        out = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.1, percent=30, threshold=2))
        d = os.path.join(SITE, "gallery", home, sub)
        os.makedirs(d, exist_ok=True)
        out.save(os.path.join(d, fname), quality=q, method=6)
    print(f"gallery {dest}")


if __name__ == "__main__":
    jobs_file = os.path.join(UP, "jobs.json")
    if not os.path.exists(jobs_file):
        print("no uploads")
        sys.exit(0)
    from PIL import Image, ImageFilter, ImageOps    # only needed when there are uploads (the action installs it then)
    jobs = json.load(io.open(jobs_file, encoding="utf-8"))
    man = json.load(io.open(MANIFEST, encoding="utf-8"))
    for job in jobs:
        (photo(job, man) if job["kind"] == "photo" else gallery(job)) if job["kind"] in ("photo", "gallery") else sys.exit(f"unknown job {job}")
    if any(j["kind"] == "photo" for j in jobs):
        write_json(MANIFEST, man, 1)
    shutil.rmtree(UP)
    print(f"{len(jobs)} upload(s) applied; admin-uploads/ removed")
