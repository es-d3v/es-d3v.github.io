"""Build the folder that goes to GitHub Pages: only the files the pages actually use, plus CNAME, robots, sitemap and
404, and the files needed to change the site later (README.md, the generators in tools/ and what they read).

Starts at index.html and follows every local reference through HTML, CSS, JS and the web manifest. Each referenced file
must exist with exactly the same upper/lower case (GitHub Pages is case-sensitive, Windows is not).
Writes ../publish (beside the site folder). Usage: python tools/build_publish.py   (from the site folder)
A copy to try out at another address (no CNAME, marked noindex):
    python tools/build_publish.py --trial --url https://es-d3v.github.io/ --repo es-d3v/es-d3v.github.io@master --out ../publish-trial
"""
import argparse
import io
import os
import re
import shutil
import sys
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.normpath(os.path.join(HERE, ".."))
OUT = os.path.normpath(os.path.join(SITE, "..", "publish"))
MARK = ".generated-by-build_publish"
DOMAIN = "caffeinevilla.in"
TEXT = {".html", ".css", ".js", ".webmanifest", ".svg"}
# Not used by the pages, but they go along so that the repository alone is enough to change the site: the guide,
# the generators with the words they print, and the two data files the generators read.
SOURCE = ["README.md", "img/photos/manifest.json", "data/places.json", "data/site.json", "data/reviews.json", "tools/copy.json", "tools/tours.json",
          "tools/tour-cuts.json", "tools/build_content.py", "tools/build_tour.py", "tools/build_publish.py", "tools/faststart.py", "tools/compose.ps1",
          "tools/serve.py", "tools/github-workflow-gallery-list.yml", "tools/apply_uploads.py", "tools/gallery_index.py"]

NOT_FOUND = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found — Caffeine Villas</title>
  <meta name="robots" content="noindex">
  <link rel="icon" type="image/svg+xml" href="/assets/logo/favicon.svg">
  <link rel="stylesheet" href="/css/fonts.css">
  <link rel="stylesheet" href="/css/tokens.css">
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; text-align: center; background: var(--green); color: var(--gold-light); font-family: var(--font-body); padding: 24px; }
    img { width: 120px; height: auto; }
    h1 { font-family: var(--font-display); font-weight: 400; letter-spacing: .12em; text-transform: uppercase; color: var(--gold); font-size: clamp(1.6rem, 5vw, 2.6rem); margin: .8em 0 .3em; }
    a { display: inline-block; margin-top: 1.4em; color: var(--green); background: var(--gold); text-decoration: none; padding: 12px 22px; border-radius: 999px; letter-spacing: .14em; text-transform: uppercase; font-size: .8rem; }
  </style>
</head>
<body>
  <main>
    <img src="/assets/logo/logo.svg" alt="">
    <h1>Page not found</h1>
    <p>That page is not here.</p>
    <a href="/">Caffeine Villas home</a>
  </main>
</body>
</html>
"""


def exact(rel):
    """True if site/<rel> exists with exactly this spelling and case."""
    d = SITE
    for part in rel.split("/"):
        if not os.path.isdir(d) or part not in os.listdir(d):
            return False
        d = os.path.join(d, part)
    return os.path.isfile(d)


def refs(rel):
    """Local files referenced by site/<rel>, as paths relative to the site folder."""
    ext = os.path.splitext(rel)[1]
    if ext not in TEXT:
        return set()
    s = io.open(os.path.join(SITE, rel), encoding="utf-8").read()
    base = os.path.dirname(rel)
    found = set()
    if ext == ".html":
        found |= set(re.findall(r'(?:href|src|poster|data-src|data-fallback)="([^"#?]+)"', s))
        for ss in re.findall(r'srcset="([^"]+)"', s):
            found |= {c.strip().split(" ")[0] for c in ss.split(",")}
        found |= set(re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", s))
    elif ext in (".css", ".svg"):
        found |= set(re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", s))
    elif ext == ".js":
        found |= set(re.findall(r"""from\s+['"]([^'"]+)['"]""", s))
        # paths written in strings resolve against the page, not the script
        found |= {"/" + m for m in re.findall(r"""['"(]((?:assets|img|css|js|data)/[\w./-]+\.\w+)""", s)}
    elif ext == ".webmanifest":
        found |= set(re.findall(r'"src":\s*"([^"]+)"', s))
    out = set()
    for f in found:
        if re.match(r"^(https?:|mailto:|tel:|data:|#|//)", f) or f in ("/", "", ".") or f.endswith("/"):
            continue                                  # another site, or a link to a folder (the home page itself)
        p = f[1:] if f.startswith("/") else os.path.normpath(os.path.join(base, f)).replace("\\", "/")
        out.add(p)
    return out


def retarget(f, url, repo, trial):
    """The page is written for https://caffeinevilla.in/ ; point its absolute addresses at wherever this copy will live."""
    page = io.open(f, encoding="utf-8").read().replace(f"https://{DOMAIN}/", url)
    if repo:                                                # the gallery lists its photo folders from this repository instead
        page = re.sub(r'(<meta name="gallery-source" content=")[^"]*', lambda m: m.group(1) + repo, page)
    if trial:                                               # a copy to try out must not be listed by search engines
        page, n = re.subn(r'<meta name="robots" content="[^"]*">', '<meta name="robots" content="noindex">', page)
        assert n == 1, f
    io.open(f, "w", encoding="utf-8", newline="\n").write(page)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=f"https://{DOMAIN}/", help="public address the folder will be served at, with the trailing slash")
    ap.add_argument("--out", default=OUT, help="folder to write")
    ap.add_argument("--repo", default="", help="owner/name@branch of the repository that serves the site: the photo gallery reads its folder list from it")
    ap.add_argument("--trial", action="store_true", help="a copy for trying out: no CNAME, no sitemap, and marked noindex")
    ap.add_argument("--pages", nargs="+", metavar="PAGE", help="only point these pages, in place, at --url/--repo/--trial: for a "
                    "repository that was published by this script and had a page regenerated in it (the admin's rebuild)")
    args = ap.parse_args()
    URL = args.url if args.url.endswith("/") else args.url + "/"
    if args.pages:
        for p in args.pages:
            retarget(os.path.join(SITE, p), URL, args.repo, args.trial)
        sys.exit(0)
    BASE = urlparse(URL).path or "/"                       # "/" for a domain root, "/name/" for a project site
    OUT = os.path.normpath(os.path.abspath(args.out))
    need, queue, missing = set(), ["index.html"], []
    while queue:
        rel = queue.pop()
        if rel in need:
            continue
        if not exact(rel):
            missing.append(rel)
            continue
        need.add(rel)
        queue.extend(refs(rel))
    # the share image is referenced by its public URL, so the scan above does not see it
    for extra in ["assets/share.jpg"] + SOURCE:
        (need.add if exact(extra) else missing.append)(extra)
    # the photo gallery is driven by its folders, not named in the pages: take everything in them
    for d, _, fs in os.walk(os.path.join(SITE, "gallery")):
        for f in fs:
            if not f.startswith("."):
                need.add(os.path.relpath(os.path.join(d, f), SITE).replace("\\", "/"))
    if missing:
        sys.exit("MISSING or wrong case:\n  " + "\n  ".join(sorted(missing)))

    if os.path.isdir(OUT):
        if not os.path.exists(os.path.join(OUT, MARK)):
            sys.exit(f"{OUT} exists but was not made by this script; not touching it")
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    io.open(os.path.join(OUT, MARK), "w").write("This folder is generated. Edit the files in site/ and run tools/build_publish.py.\n")
    total = 0
    for rel in sorted(need):
        dst = os.path.join(OUT, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(os.path.join(SITE, rel), dst)
        total += os.path.getsize(dst)
    for rel in sorted(r for r in need if r.endswith(".html")):
        retarget(os.path.join(OUT, rel), URL, args.repo, args.trial)
    man = os.path.join(OUT, "site.webmanifest")
    manifest = io.open(man, encoding="utf-8").read().replace('"start_url": "/"', f'"start_url": "{BASE}"')     # read first: opening to write empties it
    io.open(man, "w", encoding="utf-8", newline="\n").write(manifest)
    not_found = NOT_FOUND.replace('href="/', f'href="{BASE}').replace('src="/', f'src="{BASE}')
    extras = {".nojekyll": "", "404.html": not_found}
    if args.trial:
        extras["robots.txt"] = "User-agent: *\nAllow: /\nDisallow: /tools/\n"          # crawlers may read the pages, where they say noindex
    else:
        extras.update({"CNAME": DOMAIN + "\n",
                       "robots.txt": f"User-agent: *\nAllow: /\nDisallow: /tools/\n\nSitemap: {URL}sitemap.xml\n",
                       "sitemap.xml": f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>{URL}</loc></url>\n'
                                      + "".join(f"  <url><loc>{URL}{r}</loc></url>\n" for r in sorted(need) if r.endswith(".html") and r != "index.html")
                                      + "</urlset>\n"})
    for name, text in extras.items():
        io.open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n").write(text)
        total += len(text.encode("utf-8"))

    by = {}
    for rel in need:
        top = rel.split("/")[0] if "/" in rel else "(root)"
        by.setdefault(top, [0, 0]); by[top][0] += 1; by[top][1] += os.path.getsize(os.path.join(SITE, rel))
    for k in sorted(by):
        print(f"  {k:10} {by[k][0]:3} files {by[k][1] / 1024:8.1f} KB")
    print(f"published {len(need) + len(extras)} files, {total / 1048576:.2f} MB -> {OUT}")
    left = []
    for d, _, fs in os.walk(SITE):
        for f in fs:
            rel = os.path.relpath(os.path.join(d, f), SITE).replace("\\", "/")
            if rel not in need and not rel.startswith("tools/"):
                left.append(rel)
    print(f"left out ({len(left)} files not used by the page):", ", ".join(sorted(left)[:60]))
