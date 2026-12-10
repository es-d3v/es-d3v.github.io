"""Build each home's own page: a film of the home cut from the owner's videos, with buttons for its parts and the
details of each part shown over the picture.

Steps per home: join the chosen shots into one phone-ready MP4 (tools/compose.ps1, then tools/faststart.py), cut a
poster frame, save sheets of the frames around every cut (to check the times), and write <home>.html.
The page opens with the loader (js/loader.js) and the home's icon turning into its photo (js/properties.js); the film
player is js/tour.js, the styles css/tour.css.
Usage: python tools/build_tour.py [--encode] [--text] [home ...]   (from the site folder)
  --encode   remake the MP4s from ../videos
  --text     only rewrite the pages from tools/tours.json and data/site.json, with the cut times saved by the last full
             build in tools/tour-cuts.json: no video work, no OpenCV (the site admin's rebuild uses this)
Run tools/build_content.py afterwards: the main page links to the pages that exist.
"""
import io
import json
import os
import subprocess
import sys

from build_content import E, HOME_ICON, attr, HOMES, ICON, LIST, MAN, REPO, ROBOTS, SITE_URL, STAY_ID, WHATSAPP, img, items, ld, place, srcset, strip_cards

from faststart import faststart

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.normpath(os.path.join(HERE, ".."))
VIDEOS = os.path.normpath(os.path.join(SITE, "..", "videos"))
CUTS = os.path.join(HERE, "tour-cuts.json")      # where each shot starts in each finished film, and the film's length
BITRATE = 1700000          # keeps a 40 s film under 9 MB
# the photo icon of the gallery buttons and of the nav's Gallery item
GAL_ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/>'
            '<path d="m3.500 15.500 4.500-4.500 4 4 3-3 5.500 5.500"/><circle cx="15.500" cy="9.500" r="1.300"/></svg>')

# clips: the film, shot by shot, in order: (video, start s, end s, what is on screen). Times are seconds in the
#        owner's video. Shots with a logo burnt in, presenters, split screens and end cards are left out.
# parts: the buttons. `clip` is the shot a part starts on; it runs until the next part's first shot.
TOURS = json.load(io.open(os.path.join(HERE, "tours.json"), encoding="utf-8"))


def times(t):
    """Where each clip starts in the finished film, and the film's length."""
    at, out = 0.0, []
    for _, a, b, _ in t["clips"]:
        out.append(at)
        at += b - a
    return out, at


def encode(home, t):
    out = os.path.join(SITE, "assets", "video", home + ".mp4")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    runs = []                                            # shots that follow each other in the same video are taken as one run
    for v, a, b, _ in t["clips"]:
        if runs and runs[-1][0] == v and abs(runs[-1][2] - a) < .001:
            runs[-1][2] = b
        else:
            runs.append([v, a, b])
    arg = ";".join(f"{os.path.join(VIDEOS, v + '.mov')}|{a:.3f}|{b:.3f}" for v, a, b in runs)
    subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(HERE, "compose.ps1"),
                    "-Clips", arg, "-Dst", out, "-Bitrate", str(BITRATE)], check=True)
    faststart(out)
    print(f"  {home}.mp4 {os.path.getsize(out) / 1048576:.2f} MB from {len(runs)} run(s)")


def cuts(home, t):
    """Where each shot really starts in the finished film, from the film itself: joining shots leaves short frames at
    the joins, so the planned times drift. The real cut is the biggest change between two frames near each planned
    time, and its time is that frame's own timestamp. Also saves the poster and a sheet of the frame before and after
    every cut, to check by eye."""
    import cv2
    import numpy as np
    from PIL import Image
    cap = cv2.VideoCapture(os.path.join(SITE, "assets", "video", home + ".mp4"))
    planned, total = times(t)
    pc, pat = t["poster"]
    ts, diff, thumbs, prev, poster = [], [], [], None, None
    while True:
        ok, f = cap.read()
        if not ok:
            break
        ts.append(cap.get(cv2.CAP_PROP_POS_MSEC) / 1000)
        small = cv2.resize(f, (135, 240), interpolation=cv2.INTER_AREA)
        g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)
        diff.append(0 if prev is None else float(np.abs(g - prev).mean()))
        prev = g
        thumbs.append(cv2.cvtColor(small, cv2.COLOR_BGR2RGB))
        if poster is None and ts[-1] >= planned[pc] + pat:
            poster = cv2.cvtColor(f, cv2.COLOR_BGR2RGB)
    cap.release()
    dur = ts[-1] + .04
    assert abs(dur - total) < .3, (home, dur, total)
    Image.fromarray(poster).save(os.path.join(SITE, "assets", "video", home + "-poster.webp"), quality=72, method=6)
    at_frame = [0]
    for at in planned[1:]:
        k = min(range(len(ts)), key=lambda i: abs(ts[i] - at))
        at_frame.append(max(range(max(1, k - 8), min(len(ts) - 1, k + 8) + 1), key=lambda i: diff[i]))
    starts = [ts[i] for i in at_frame]
    part_clips = {p["clip"] for p in t["parts"]}
    cells = []
    for i, k in enumerate(at_frame):
        pair = np.hstack([thumbs[max(0, k - 1)], thumbs[k]])
        cv2.putText(pair, f"{i}{' PART' if i in part_clips else ''} {starts[i]:.2f}", (4, 18), cv2.FONT_HERSHEY_SIMPLEX, .5, (255, 255, 0), 2)
        cells.append(pair)
    while len(cells) % 4:
        cells.append(np.zeros_like(cells[0]))
    if os.path.isdir(os.path.join(VIDEOS, "_sheets")):          # a sheet to check the cuts by eye, where the original videos are
        Image.fromarray(np.vstack([np.hstack(cells[i:i + 4]) for i in range(0, len(cells), 4)])).save(os.path.join(VIDEOS, "_sheets", f"_cuts_{home}.jpg"), quality=85)
    return starts, dur


def build(home, t):
    h = next(x for x in HOMES if x["id"] == home)
    name = h["name"]
    saved = json.load(io.open(CUTS, encoding="utf-8")) if os.path.exists(CUTS) else {}
    if "--text" in sys.argv:
        if home not in saved or len(saved[home]["starts"]) != len(t["clips"]):
            sys.exit(f"{home}: no saved cut times for its {len(t['clips'])} shots in {CUTS}; run a full build first")
        starts, dur = saved[home]["starts"], saved[home]["dur"]
    else:
        if "--encode" in sys.argv or not os.path.exists(os.path.join(SITE, "assets", "video", home + ".mp4")):
            encode(home, t)
        starts, dur = cuts(home, t)
        saved[home] = {"starts": [round(s, 4) for s in starts], "dur": round(dur, 4)}
        io.open(CUTS, "w", encoding="utf-8", newline="\n").write(json.dumps(saved, indent=1) + "\n")
        starts, dur = saved[home]["starts"], saved[home]["dur"]
    parts, n = t["parts"], len(t["parts"])
    ends = [starts[p["clip"]] for p in parts[1:]] + [dur]

    chs, segs = [], []
    for i, p in enumerate(parts):
        m = MAN[p["photo"]]
        at = "%s.parts.%d" % (home, i)
        photo = (f'<img class="ch-photo" src="img/photos/{p["photo"]}-800.webp" srcset="{srcset(p["photo"])}" sizes="(min-width: 900px) 38vw, 1px" '
                 f'width="{m["w"]}" height="{m["h"]}" alt="" loading="lazy" decoding="async">')
        # a part is entered just inside its first frame, so a jump to it never shows the last frame of the shot before
        chs.append(f'''        <article class="ch" data-start="{starts[p["clip"]] + (.004 if p["clip"] else 0):.3f}" data-end="{ends[i]:.3f}" data-name="{attr(p["name"])}">
          <p class="ch-n">{i + 1:02d} / {n:02d} &#183; <span{E(at + ".name", "tours")}>{p["name"]}</span></p>
          <h2{E(at + ".head", "tours")}>{p["head"]}</h2>
          <ul class="chips"{LIST(at + ".chips", "tours")}>{items(at + ".chips", p["chips"], "tours")}</ul>
          <ul class="points"{LIST(at + ".points", "tours")}>{items(at + ".points", p["points"], "tours")}</ul>
          {photo}
        </article>''')
        segs.append(f'<button type="button" class="seg" aria-label="{attr(p["name"])}"><i><b></b></i><span{E(at + ".short", "tours")}>{p["short"]}</span></button>')
    shots = ";".join(f"{at:.3f}|{c[3]}" for at, c in zip(starts, t["clips"]))
    facts = "".join(f"<li><b>{v}</b><span>{k}</span></li>" for v, k in [h["facts"][2], h["facts"][0], (t["beds"], "beds"), h["facts"][1]])
    cards = strip_cards(h)
    line = E(home + "_line")                     # the home's line under its name, from copy.json
    others = "".join(f'<a class="link" href="{o["id"]}.html">{o["name"]}</a>' if o["id"] in TOURS else f'<a class="link" href="./#home-{o["id"]}">{o["name"]}</a>'
                     for o in HOMES if o["id"] != home)
    pm = MAN[h["photo"]]
    picks = "".join(f'<a class="pick{" here" if o["id"] == home else ""}" href="{o["id"]}.html"{" aria-current=\"page\"" if o["id"] == home else ""}>'
                    f'<svg viewBox="0 0 100 100" aria-hidden="true">{HOME_ICON[o["id"]]}</svg><span>{o["name"]}</span></a>' for o in HOMES)
    # what search engines and link previews read: the page's own title and description, and the home, its film and
    # its place in the site as structured data
    q = lambda v: v.replace("&", "&amp;").replace('"', "&quot;")
    page = f"{SITE_URL}{home}.html"
    this = place(h)
    this.update({"containedInPlace": {"@type": "LodgingBusiness", "@id": STAY_ID, "name": "Caffeine Villas", "url": SITE_URL},
                 "amenityFeature": [{"@type": "LocationFeatureSpecification", "name": x, "value": True} for x in t["included"]]})
    data = ld([{"@type": "BreadcrumbList", "itemListElement": [
                   {"@type": "ListItem", "position": 1, "name": "Caffeine Villas", "item": SITE_URL},
                   {"@type": "ListItem", "position": 2, "name": name, "item": page}]},
               this,
               {"@type": "VideoObject", "name": f"A film of {name}, Caffeine Villas", "description": t["desc"],
                "thumbnailUrl": f"{SITE_URL}assets/video/{home}-poster.webp", "contentUrl": f"{SITE_URL}assets/video/{home}.mp4",
                "uploadDate": t["filmed"] + "T00:00:00+05:30", "duration": f"PT{round(dur)}S"}])
    html = f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{q(t["title"])}</title>
  <meta name="description" content="{q(t["desc"])}">
  <meta name="robots" content="{ROBOTS}">
  <meta name="theme-color" content="#03220a">
  <link rel="canonical" href="{page}">
  <meta name="gallery-source" content="{REPO}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Caffeine Villas">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="{q(t["title"])}">
  <meta property="og:description" content="{q(t["desc"])}">
  <meta property="og:url" content="{page}">
  <meta property="og:image" content="https://caffeinevilla.in/assets/share.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The Heritage house at Caffeine Villas, with the logo and name">
  <meta name="twitter:card" content="summary_large_image">
  {data}
  <link rel="icon" href="assets/icons/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="assets/logo/favicon.svg">
  <link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">
  <link rel="preload" as="font" href="assets/fonts/marcellus-regular.woff2" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="css/fonts.css">
  <link rel="stylesheet" href="css/tokens.css">
  <link rel="stylesheet" href="css/main.css">
  <link rel="stylesheet" href="css/content.css">
  <link rel="stylesheet" href="css/tour.css">
  <link rel="stylesheet" href="css/gallery.css">
  <link rel="stylesheet" href="css/scroll.css">
  <noscript><style>
    body.loading {{ overflow: auto; height: auto; }} body.loading::before, .logo, .film-intro, .film-bar, .film-acts, .film-big {{ display: none; }}
    .film .film-card {{ bottom: 70px; visibility: visible; }} .ch:first-child {{ display: block; }} .reveal {{ opacity: 1; transform: none; }}
  </style></noscript>
</head>
<body class="tour-page loading has-dock">

<header class="tour-top">
  <a class="tour-back" href="./#home-{home}" aria-label="Back to Caffeine Villas"><img src="assets/logo/logo.svg" alt="" width="34" height="33"><span>Caffeine Villas</span></a>
  <a class="wa" href="{WHATSAPP}" rel="noopener">WhatsApp</a>
</header>

<!-- the loader: the house fills with coffee beans (js/loader.js) -->
<div class="logo" id="logo" aria-hidden="true"></div>

<main>
  <!-- The film of the home (js/tour.js). It opens on the home's icon turning into its photo (js/properties.js), with a
       button that starts the film once it has downloaded. The buttons at the bottom are the film's parts: a tap goes to
       that part and stays on it, with the details of that part over the picture. The page below scrolls as usual. -->
  <section class="film prop" id="film" data-prop="{home}" aria-label="A film of {name}" data-shots="{shots}">
    <canvas class="film-glow" width="27" height="48" aria-hidden="true"></canvas>
    <video class="film-video" muted playsinline preload="none" controls disablepictureinpicture poster="assets/video/{home}-poster.webp" width="720" height="1280">
      <source src="assets/video/{home}.mp4" type="video/mp4">
    </video>
    <button type="button" class="film-big" aria-label="Play the film"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>

    <div class="film-card">
      <p class="film-k"><span class="film-home">{name}</span><span class="film-shot" aria-hidden="true"></span></p>
      <div class="film-chs">
{chr(10).join(chs)}
      </div>
      <div class="film-acts">
        <button type="button" class="film-more">Details of this part</button>
        <button type="button" class="film-go">Continue the film</button>
      </div>
    </div>

    <div class="film-end">
      <p class="kicker"{line}>{h["line"]}</p>
      <p class="film-end-name">{name}</p>
      <div class="film-end-acts">
        <a class="film-btn solid" href="#details">Rooms and details</a>
        <button type="button" class="film-btn film-again">Watch again</button>
        <a class="film-btn" href="{WHATSAPP}" rel="noopener">Ask on WhatsApp</a>
      </div>
    </div>

    <nav class="film-bar" aria-label="Parts of the film">
      <button type="button" class="film-play" aria-label="Pause the film"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/><path class="i-play" d="M8 5l11 7-11 7z"/></svg></button>
      <div class="film-track">{"".join(segs)}</div>
    </nav>

    <div class="prop-stage film-intro">
      <img class="prop-photo" src="img/photos/{h["photo"]}-800.webp" srcset="{srcset(h["photo"])}" sizes="100vw" width="{pm["w"]}" height="{pm["h"]}" alt="{h["photo_alt"]}" decoding="async" fetchpriority="high">
      <svg class="prop-lines" aria-hidden="true"></svg>
      <div class="prop-title">
        <p class="kicker"{line}>{h["line"]}</p>
        <div class="prop-name"><h1>{name}</h1><button type="button" class="prop-go film-start" aria-disabled="true"><i></i><span>Loading the tour</span></button></div>
      </div>
    </div>
  </section>
  <a class="peek" href="#details"><span{E(home + ".peek", "tours")}>{t["peek"]}</span><b aria-hidden="true">&#8595;</b></a>

  <section class="tour-end" id="details">
    <div class="tour-sum reveal">
      <p class="kicker"{line}>{h["line"]}</p>
      <h2>{name}</h2>
      <ul class="facts">{facts}</ul>
      <p class="panel-copy"{E(home + "_text")}>{h["text"]}</p>
    </div>
    <!-- the photos, right under the words: a row of the best ones, and the full gallery (every photo in the home's
         folders, gallery/{home}/<category>/ and gallery/shared/<category>/, js/gallery.js) from a button above the row
         and a larger one under it. Both stay hidden until the gallery has photos to show. -->
    <div class="tour-photos">
      <div class="photos-head reveal"><h3>Photos</h3><button type="button" class="gal-open gal-open-top" hidden>{GAL_ICON}<span>View full gallery</span><span class="gal-n"></span></button></div>
      <div class="strip-wrap reveal">
        <div class="strip" tabindex="0" aria-label="{name} photos. Swipe or use the arrow keys.">
{cards}
        </div>
        <div class="strip-nav"><button type="button" class="strip-btn" data-dir="-1" aria-label="Previous photo">&#8592;</button><span class="strip-count" aria-hidden="true"></span><button type="button" class="strip-btn" data-dir="1" aria-label="Next photo">&#8594;</button></div>
      </div>
      <div class="gal-open-wrap reveal"><button type="button" class="gal-open gal-open-main" hidden>{GAL_ICON}<span>View full gallery</span><span class="gal-n"></span></button></div>
    </div>
    <!-- what comes with the home and what to know before booking, at the end -->
    <div class="tour-cols">
      <div class="reveal"><h3>Included</h3><ul class="amen"{LIST(home + ".included", "tours")}>{items(home + ".included", t["included"], "tours")}</ul></div>
      <div class="reveal"><h3>Good to know</h3><ul class="know"{LIST(home + ".know", "tours")}>{items(home + ".know", t["know"], "tours")}</ul></div>
    </div>
    <div class="tour-close reveal">
      <a class="tour-cta" href="{WHATSAPP}" rel="noopener">Ask about {name} on WhatsApp</a>
      <div class="tour-others"><span>The other homes</span>{others}<a class="link" href="./">The estate</a></div>
    </div>
  </section>
</main>

<footer class="foot">
  <img src="assets/logo/logo.svg" alt="" width="64" height="64" loading="lazy">
  <p class="foot-name">Caffeine Villas</p>
  <p class="foot-line">Estd. 2019 &#183; Wayanad, Kerala</p>
</footer>

<!-- the bottom nav: the main page, the three homes, the photo gallery (js/tournav.js) -->
<nav class="dock dock-3" id="dock" aria-label="Go to">
  <a class="dock-i" href="./"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON["home"]}</svg><span>Home</span></a>
  <div class="dock-mid">
    <div class="dock-pick" id="dock-pick">{picks}</div>
    <a class="dock-homes" href="./#home-{home}" role="button" aria-expanded="false" aria-controls="dock-pick"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON["homes"]}</svg><span>Homes</span></a>
  </div>
  <button type="button" class="dock-i dock-gal">{GAL_ICON}<span>Gallery</span></button>
</nav>

<div class="gal" id="gallery" data-home="{home}" data-name="{name}" role="dialog" aria-modal="true" aria-label="{name} photo gallery" hidden></div>

<script type="module" src="js/smooth.js"></script>
<script type="module" src="js/loader.js"></script>
<script type="module" src="js/properties.js"></script>
<script type="module" src="js/tour.js"></script>
<script type="module" src="js/content.js"></script>
<script type="module" src="js/gallery.js"></script>
<script type="module" src="js/tournav.js"></script>
</body>
</html>
'''
    io.open(os.path.join(SITE, home + ".html"), "w", encoding="utf-8", newline="\n").write(html)
    print(f"{home}.html written; film {dur:.2f} s, {len(t['clips'])} shots, {n} parts; check the cuts in videos/_sheets/_cuts_{home}.jpg")


if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("--")] or list(TOURS)
    for home in want:
        build(home, TOURS[home])
