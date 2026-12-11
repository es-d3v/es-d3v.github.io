"""Generate the <main> block of index.html and splice it in, and set the words above it (title, link preview,
the two lines under the logo).

The words: tools/copy.json holds every sentence of the main page; tools/tours.json holds the homes' own pages.
Edit the words there, then run tools/build_tour.py and this script.

Order: the estate (drone photo, text) -> the three homes -> amenities -> reviews -> around -> contact -> footer.
Around Wayanad is built from data/places.json (distances and drive times looked up once; edit a place's note there).
This script also writes around.html, the page with every place on it (the compass, the list, filters by direction and
by type); the main page links to it, and on a phone shows the compass with one place card instead of the whole list.
The homes are one section of three cards: each card's picture is a drawn icon that turns into its photo when it is
hovered (on a phone, when the card is scrolled up past the lower third of the screen; js/properties.js), and the whole
card is one link to that home's own page, where its photos are. HOMES (below) is also read by tools/build_tour.py.

Usage: python tools/build_content.py   (from the site folder). Do not hand-edit the <main> block or around.html; edit this file.
"""
import io
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "..", "index.html")
MAN = json.load(open(os.path.join(HERE, "..", "img", "photos", "manifest.json")))
# Every sentence on the main page is in tools/copy.json (the homes' own pages: tools/tours.json). Edit the words there.
_amp = lambda v: v.replace("&", "&amp;") if isinstance(v, str) else [x.replace("&", "&amp;") for x in v]
COPY = {k: _amp(v) for k, v in json.load(io.open(os.path.join(HERE, "copy.json"), encoding="utf-8")).items()}
# Contact details and each home's strip of photos (edited in the site admin, or by hand)
SITE_DATA = json.load(io.open(os.path.join(HERE, "..", "data", "site.json"), encoding="utf-8"))
attr = lambda v: _amp(v).replace('"', "&quot;")

# Marks for the site admin (admin/ beside the site folder); visitors see no difference.
#   data-cms="<source>:<entry>"           the element's words are that entry, edited in place
#   data-cms-list="<source>:<entry>"      a list whose items are that entry's lines: items can be added and removed
#   data-cms-photo="site:shots.<home>.N"  a strip photo that can be replaced, with its label and alt text
#   data-cms-record="places:places.N"     a place, edited in a small form (name, note, distance, time)
#   data-cms-places="<area>"              the list of places of one area: a place can be added to it
# <source> is copy (tools/copy.json), tours (tools/tours.json), places (data/places.json) or site (data/site.json).
E = lambda key, src="copy": f' data-cms="{src}:{key}"'
LIST = lambda key, src="copy": f' data-cms-list="{src}:{key}"'


def srcset(name):
    return ", ".join(f"img/photos/{name}-{w}.webp {w}w" for w in MAN[name]["widths"])


def img(name, alt, sizes, cls="", lazy=True):
    m = MAN[name]
    c = f' class="{cls}"' if cls else ""
    lz = ' loading="lazy"' if lazy else ""
    return (f'<img{c} src="img/photos/{name}-800.webp" srcset="{srcset(name)}" sizes="{sizes}" '
            f'width="{m["w"]}" height="{m["h"]}" alt="{alt}"{lz} decoding="async">')


HOMES = [
    dict(id="heritage", name="Heritage", line=COPY["heritage_line"], photo="h-night", photo_alt="The lantern-lit front pavilion of Heritage at night",
         text=COPY["heritage_text"],
         facts=[("3", "bedrooms"), ("3", "bathrooms"), ("10", "guests")]),
    dict(id="crater", name="Crater", line=COPY["crater_line"], photo="c-fire", photo_alt="A campfire burning in Crater's fire-pit ring at night",
         text=COPY["crater_text"],
         facts=[("2", "bedrooms"), ("2", "bathrooms"), ("11", "guests")]),
    dict(id="beans", name="Beans", line=COPY["beans_line"], photo="b-front", photo_alt="Beans: two gabled two-storey blocks joined by an open link",
         text=COPY["beans_text"],
         facts=[("8", "bedrooms"), ("8", "bathrooms"), ("16", "guests")]),
]
# each home's strip of photos: (photo name, label, alt text), from data/site.json
for _h in HOMES:
    _h["shots"] = [(s["photo"], _amp(s["label"]), attr(s["alt"])) for s in SITE_DATA["shots"][_h["id"]]]


def strip_cards(h):
    """The figures of a home's strip of photos, marked so the admin can replace a photo or change its label."""
    out = []
    for i, (n, label, alt) in enumerate(h["shots"]):
        key = "shots.%s.%d" % (h["id"], i)
        tall = " tall" if MAN[n]["h"] > MAN[n]["w"] else ""
        out.append(f'        <figure class="snap{tall}" data-cms-photo="site:{key}">{img(n, alt, "(min-width: 900px) min(51vw, 840px), 87vw")}'
                   f'<figcaption{E(key + ".label", "site")}>{label}</figcaption></figure>')
    return "\n".join(out)


def home_card(h):
    """A home as one card of the homes section, the whole card one link to the home's own page (the same tab): its
    picture (a drawn icon that turns into the photo, js/properties.js), its name, its line and three numbers (bedrooms,
    bathrooms, guests). The home's paragraph (<id>_text) is on its own page, not here.
    The line stays editable in the site admin inside the link: the admin's editor catches the click on a data-cms element
    before the link sees it."""
    facts = "".join(f"<li><b>{v}</b><span>{k}</span></li>" for v, k in h["facts"])
    page = h["id"] + ".html"
    return f'''    <article class="home-card prop reveal" id="home-{h["id"]}" data-prop="{h["id"]}">
      <a class="home-link" href="{page}" draggable="false">
        <div class="home-media prop-stage">
          {img(h["photo"], h["photo_alt"], "(min-width: 900px) 33vw, 100vw", cls="prop-photo")}
          <svg class="prop-lines" aria-hidden="true"></svg>
        </div>
        <div class="home-info">
          <h3>{h["name"]}</h3>
          <p class="home-line"{E(h["id"] + "_line")}>{h["line"]}</p>
          <ul class="facts">{facts}</ul>
        </div>
      </a>
    </article>'''


def homes():
    """The three homes, side by side (one above the other on a phone)."""
    return f'''  <!-- The three homes: hover a card (on a phone, scroll it up past the lower third) and its drawn icon turns into its photo; a click opens its page -->
  <section class="homes" id="homes" aria-labelledby="homes-h">
    <div class="homes-head reveal">
      <p class="kicker"{E("homes_kicker")}>{COPY["homes_kicker"]}</p>
      <h2 id="homes-h"{E("homes_h2")}>{COPY["homes_h2"]}</h2>
      <p class="homes-hint"><span class="hh-fine"{E("homes_hint_hover")}>{COPY["homes_hint_hover"]}</span><span class="hh-touch"{E("homes_hint_touch")}>{COPY["homes_hint_touch"]}</span></p>
    </div>
    <div class="homes-grid">
{chr(10).join(home_card(h) for h in HOMES)}
    </div>
  </section>'''


AMENITIES = COPY["amenities"]


def items(key, values, src="copy"):
    """The <li> lines of a list, each marked as its entry."""
    return "".join("<li%s>%s</li>" % (E("%s.%d" % (key, i), src), v) for i, v in enumerate(values))

# ---------- around Wayanad: a compass of places, numbered to match the list ----------
PLACES = json.load(io.open(os.path.join(HERE, "..", "data", "places.json"), encoding="utf-8"))
# Places that lie the same way from the estate, and near each other, are listed together: clockwise from north, and
# within a group in the order you reach them going out. The numbers on the compass follow the same order.
# Each place names its area in data/places.json; within an area places keep the file's order.
WAYS = ["North", "East", "South-east", "South", "West and south-west"]
AREAS = [(way, sub, [p["name"] for p in PLACES["places"] if p.get("area") == way]) for way, sub in zip(WAYS, COPY["area_subheads"])]
BY_NAME = {p["name"]: p for p in PLACES["places"]}
LOCAL = [BY_NAME[n] for _, _, names in AREAS for n in names]
assert {p["name"] for p in LOCAL} == {p["name"] for p in PLACES["places"] if p["kind"] != "arrival"}, "a place has no area, or an area not in WAYS"
assert len(BY_NAME) == len(PLACES["places"]), "two places have the same name"
ARRIVE = sorted((p for p in PLACES["places"] if p["kind"] == "arrival"), key=lambda p: p["km"])
# the short names of the areas on the direction pills and chips, and the kinds of place on the type chips (around.html),
# in this order; their words are in copy.json (around_pills, kind_labels)
PILL = dict(zip(WAYS, COPY["around_pills"]))
KINDS = ["town", "nature", "heritage", "wildlife", "water"]
KIND_LABEL = dict(zip(KINDS, COPY["kind_labels"]))
assert len(PILL) == len(WAYS) and len(KIND_LABEL) == len(KINDS), "around_pills or kind_labels in copy.json has the wrong number of entries"
assert {p["kind"] for p in LOCAL} <= set(KINDS), "a place has a kind that has no chip (KINDS)"
MAPS = "https://www.google.com/maps/search/?api=1&query=Caffeine+Villas%2C+Varadoor%2C+Kaniyambetta%2C+Wayanad"
C, KM = 300, 9.0          # centre of the drawing and pixels per kilometre (straight-line)


def dur(m):
    h, r = divmod(m, 60)
    return f"{m} min" if not h else (f"{h} hr {r} min" if r else f"{h} hr")


def xy(bearing, km):
    a = math.radians(bearing)
    return C + km * KM * math.sin(a), C - km * KM * math.cos(a)


def compass():
    out = ['<svg class="compass" viewBox="-34 -34 668 668" role="img" aria-label="Where the places in the list lie around Caffeine Villas, by direction and straight-line distance">']
    for km in (10, 20, 30):
        out.append(f'<circle class="ring" cx="{C}" cy="{C}" r="{km * KM:.0f}"/>')
        out.append(f'<text class="ring-t" x="{C + km * KM - 6:.0f}" y="{C - 6}" text-anchor="end">{km} km</text>')
    out.append(f'<path class="north" d="M{C} {C - 30 * KM - 8} v-14 m-5 6 l5 -6 l5 6"/><text class="north-t" x="{C}" y="{C - 30 * KM - 28}" text-anchor="middle">N</text>')
    # the ways in: a tick past the last ring and a name, at the bearing of each
    for label, b in (("Kannur", 291), ("Kozhikode", 208), ("Mysuru &#183; Bengaluru", 45)):
        (x1, y1), (x2, y2), (tx, ty) = xy(b, 31), xy(b, 32.6), xy(b, 34.6)
        out.append(f'<line class="way" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/><text class="way-t" x="{tx:.1f}" y="{ty + 4:.1f}" text-anchor="middle">{label}</text>')
    # each spoke and pin carries its place's area and kind (the pills and chips light them, js/around.js) and the pin its
    # centre (a tap picks the nearest pin, so small pins close together can still be told apart)
    for i, p in enumerate(LOCAL, 1):
        x, y = xy(p["bearing"], p["straight_km"])
        out.append(f'<line class="spoke" data-i="{i}" data-area="{p["area"]}" data-kind="{p["kind"]}" x1="{C}" y1="{C}" x2="{x:.1f}" y2="{y:.1f}" pathLength="1" style="--d:{.25 + i * .05:.2f}s"/>')
    for i, p in enumerate(LOCAL, 1):
        x, y = xy(p["bearing"], p["straight_km"])
        out.append(f'<g class="pin" data-i="{i}" data-area="{p["area"]}" data-kind="{p["kind"]}" data-x="{x:.1f}" data-y="{y:.1f}" transform="translate({x:.1f} {y:.1f})"><g class="pin-in" style="--d:{.45 + i * .05:.2f}s">'
                   f'<circle r="12.5"/><text y="4.3" text-anchor="middle">{i}</text></g><title>{p["name"]}, {p["km"]} km by road</title></g>')
    out.append(f'<g class="here" transform="translate({C} {C})"><circle r="21"/><path d="M-11 1 L0 -10 L11 1 M-8 -1.5 V10 H8 V-1.5 M5 -5.5 V-10"/></g>')
    out.append("</svg>")
    return "".join(out)


def areas():
    out, first = [], 1
    for way, where, names in AREAS:
        out.append(f'<div class="area" data-area="{way}"><h3 class="reveal"><b>{way}</b>{where}</h3>'
                   f'<ol class="places" start="{first}" data-cms-places="{way}">{place_rows([BY_NAME[n] for n in names], True, first)}</ol></div>')
        first += len(names)
    return "\n      ".join(out)


def place_rows(places, numbered, first=1):
    rows = []
    for i, p in enumerate(places, first):
        n = f'<span class="pl-n">{i}</span>' if numbered else ""
        di = f' data-i="{i}" data-area="{p["area"]}" data-kind="{p["kind"]}"' if numbered else ""
        di += f' data-cms-record="places:places.{PLACES["places"].index(p)}"'
        rows.append(f'<li class="reveal"{di}>{n}<span class="pl-name">{p["name"]}<small>{p["note"]}</small></span>'
                    f'<span class="pl-d"><b>{p["km"]} km</b><small>about {dur(p["min"])}</small></span></li>')
    return "".join(rows)


def arrive():
    """The ways in (airports, the station, Mysuru, Bengaluru): a fold that is open by default; on a phone's main page
    js/around.js closes it, so the section stays short."""
    return (f'<details class="arrive" open><summary><h3 class="reveal">Getting here</h3><i aria-hidden="true"></i></summary>'
            f'<ul class="places" data-cms-places="arrival">{place_rows(ARRIVE, False)}</ul></details>')


def pick():
    """Phones, main page: the compass becomes the control. One place card under it (walked with its arrows or a swipe),
    then a pill for each direction. Hidden in the HTML: js/around.js shows it on a narrow screen and hides the list
    instead, so without scripts (and on a wide screen) the full list is what shows."""
    pills = "".join(f'<button type="button" class="pill" data-area="{way}" aria-pressed="false"{E("around_pills.%d" % k)}>{PILL[way]}</button>'
                    for k, way in enumerate(WAYS))
    return f'''<div class="around-pick" hidden>
        <p class="pick-hint"{E("around_card_hint")}>{COPY["around_card_hint"]}</p>
        <div class="pcard" role="group" aria-label="Place" tabindex="0">
          <div class="pc-body" aria-live="polite">
            <p class="pc-top"><span class="pl-n"></span><span class="pc-area"></span></p>
            <div class="pc-main"><p class="pc-name"><span></span><small></small></p><p class="pc-d"><b></b><small></small></p></div>
          </div>
          <div class="pc-nav"><button type="button" class="pc-btn" data-dir="-1"><b aria-hidden="true">&#8249;</b><span></span></button><button type="button" class="pc-btn" data-dir="1"><span></span><b aria-hidden="true">&#8250;</b></button></div>
        </div>
        <div class="pills" role="group" aria-label="Directions">{pills}<button type="button" class="pill" data-area="" aria-pressed="true"{E("around_all")}>{COPY["around_all"]}</button></div>
      </div>'''


# ---------- the bottom nav ----------
# Home at the left end, contact at the right, the three homes behind the button in the middle (js/nav.js opens the
# picker; without scripts it is a plain link to the homes section). Each home in the picker is a link to its own page.
ICON = {
    "home": '<path d="M3.5 11 12 3.5l8.5 7.5"/><path d="M5.5 9.6V20h13V9.6"/><path d="M10 20v-5.5h4V20"/>',
    "amenities": '<path d="M5 10h11v4.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5z"/><path d="M16 11h1.6a2.4 2.4 0 0 1 0 4.8H16"/><path d="M8.5 3.5v3M12.5 3.5v3"/>',
    "homes": '<path d="M8.2 20v-8.4L12 7.8l3.8 3.8V20"/><path d="M2.5 20v-5.4l2.9-2.9 2.8 2.8"/><path d="M21.500 20v-5.4l-2.9-2.9-2.8 2.800"/><path d="M1.500 20h21"/>',
    "around": '<circle cx="12" cy="12" r="8.6"/><path d="m15.6 8.4-2.100 5.100-5.100 2.100 2.100-5.100z"/>',
    "contact": '<path d="M4 5h16v11.500H10L5.500 20v-3.500H4z"/><path d="M8 9.500h8M8 12.500h5"/>',
}
# the homes' own icons, drawn small: the same shapes that turn into their photos (js/properties.js)
HOME_ICON = {
    "heritage": '<path d="M8 46 50 14l42 32M8 46h84M30 46v38M36 46v38M64 46v38M70 46v38M22 84h56M40 90h20M44 84V60h12v24"/>'
                '<path d="M19 46v6M81 46v6"/><path class="lit" d="M15 55h8l1.500 4-2 8h-7l-2-8zM77 55h8l1.500 4-2 8h-7l-2-8z"/>',
    "crater": '<path d="M63.500 22.600A36 36 0 1 1 36.500 22.600M63.200 29A30 30 0 1 1 36.800 29"/><ellipse cx="50" cy="72" rx="12" ry="3.600"/>'
              '<path class="lit" d="M50 8c7 20 13 38 9 52-2 8-5 12-9 12s-7-4-9-12c-4-14 2-32 9-52z"/>',
    "beans": '<ellipse cx="30" cy="50" rx="17" ry="28" transform="rotate(-8 30 50)"/><path d="M30 24c9 14-9 38 0 52" transform="rotate(-8 30 50)"/>'
             '<ellipse cx="70" cy="50" rx="17" ry="28" transform="rotate(8 70 50)"/><path d="M70 24c9 14-9 38 0 52" transform="rotate(8 70 50)"/>',
}


def dock():
    item = lambda href, key, label: f'<a class="dock-i" href="{href}"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON[key]}</svg><span>{label}</span></a>'
    picks = "".join(f'<a class="pick" href="{h["id"]}.html"><svg viewBox="0 0 100 100" aria-hidden="true">{HOME_ICON[h["id"]]}</svg><span>{h["name"]}</span></a>'
                    for h in HOMES)
    return f'''<nav class="dock" id="dock" aria-label="Go to">
  {item("#top", "home", "Home")}
  {item("#amenities", "amenities", "Amenities")}
  <div class="dock-mid">
    <div class="dock-pick" id="dock-pick">{picks}</div>
    <a class="dock-homes" href="#homes" role="button" aria-expanded="false" aria-controls="dock-pick"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON["homes"]}</svg><span>Homes</span></a>
  </div>
  {item("#around", "around", "Around")}
  {item("#contact", "contact", "Contact")}
</nav>'''


# ---------- contact ----------
# from data/site.json; the phone number as written there is shown, and its digits make the call and WhatsApp links
CONTACT = SITE_DATA["contact"]
PHONE, MAIL, INSTA = _amp(CONTACT["phone"]), _amp(CONTACT["email"]), _amp(CONTACT["instagram"])
TEL = "+" + re.sub(r"\D", "", CONTACT["phone"])
WHATSAPP = "https://api.whatsapp.com/send?phone=" + TEL[1:]
# No links to Airbnb, Booking.com or MakeMyTrip anywhere on the site (owner's decision, 2026-12-02): contact is direct.


MAIN = f'''<main id="top">

  <!-- The estate: Heritage and the pool from above after dark, shown whole beside the text (it moves slower than the page); on a phone it sits above the text -->
  <section class="estate" id="estate">
    <div class="estate-bg" data-parallax-bg=".3">{img("estate-night", "Heritage's tiled roofs, its stone forecourt and the lit pool seen from above after dark, with the lamps on", "(min-width: 900px) 40vw, 100vw")}</div>
    <div class="estate-text">
      <p class="kicker reveal"{E("estate_kicker")}>{COPY["estate_kicker"]}</p>
      <h2 class="reveal"{E("estate_h2")}>{COPY["estate_h2"]}</h2>
      <p class="lede reveal"{E("estate_p1")}>{COPY["estate_p1"]}</p>
      <p class="lede reveal"{E("estate_p2")}>{COPY["estate_p2"]}</p>
      <p class="estate-cap reveal">Heritage, its forecourt and the pool, from above, after dark.</p>
    </div>
  </section>

{homes()}

  <!-- Amenities -->
  <section class="amenities" id="amenities">
    <div class="amenities-text reveal">
      <p class="kicker"{E("amen_kicker")}>{COPY["amen_kicker"]}</p>
      <h2{E("amen_h2")}>{COPY["amen_h2"]}</h2>
      <ul class="amen"{LIST("amenities")}>{items("amenities", AMENITIES)}</ul>
      <p class="note">No air conditioning. No pets. Check-in from 12 pm, check-out by 10 am.</p>
    </div>
    <figure class="frame amenities-photo reveal" data-parallax-inner=".1">{img("pool-day", "The swimming pool with Heritage's tiled roofs and palms behind", "(min-width: 900px) 44vw, 100vw", cls="frame-img")}</figure>
  </section>

  <!-- What guests say: the Google rating, then guests' reviews rolling past on a wavy line of coffee beans. All of it comes from
       data/reviews.json (js/reviews.js fills it); a review shows once its text is in that file -->
  <section class="reviews" id="reviews" aria-label="What guests say" hidden>
    <div class="reviews-head reveal">
      <p class="kicker"{E("reviews_kicker")}>{COPY["reviews_kicker"]}</p>
      <p class="reviews-num"><b></b><span aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span></p>
      <p class="reviews-count"></p>
      <a class="link reviews-link" target="_blank" rel="noopener">Read the reviews on Google</a>
    </div>
    <div class="reviews-band" hidden>
      <canvas class="reviews-wave" aria-hidden="true"></canvas>
    </div>
  </section>

  <!-- Around Wayanad: the compass stays in view while the list scrolls; numbers on it match the list. On a phone the
       compass is the control instead: a tap on a number (or a direction pill) shows that place in one card under it,
       and the full list is on its own page, around.html (js/around.js) -->
  <section class="around" id="around">
    <div class="around-head reveal">
      <p class="kicker"{E("around_kicker")}>{COPY["around_kicker"]}</p>
      <h2{E("around_h2")}>{COPY["around_h2"]}</h2>
      <p class="lede"{E("around_lede")}>{COPY["around_lede"]}</p>
    </div>
    <div class="around-map reveal">
      {compass()}
      {pick()}
      <p class="map-cap">Rings are straight-line distance. The list gives distance by road.</p>
      <p class="around-links"><a class="link solid" href="around.html"{E("around_see_all")}>{COPY["around_see_all"]}</a><a class="link" href="{MAPS}" target="_blank" rel="noopener">Open in Google Maps</a></p>
    </div>
    <div class="around-list">
      {areas()}
      {arrive()}
      <p class="note reveal">Distances are by road from the estate. Driving times are for a clear road, so allow a little more.</p>
    </div>
  </section>

  <!-- Contact -->
  <section class="contact" id="contact">
    <div class="contact-bg" data-parallax-bg=".25">{img("estate-palms", "", "60vw")}</div>
    <div class="contact-in">
      <div class="contact-text reveal">
        <p class="kicker"{E("contact_kicker")}>{COPY["contact_kicker"]}</p>
        <h2>Where every morning<br>is a fresh brew</h2>
        <p class="lede"{E("contact_lede")}>{COPY["contact_lede"]}</p>
      </div>
      <div class="reach-wrap reveal">
        <ul class="reach">
          <li><span>WhatsApp</span><a href="{WHATSAPP}" target="_blank" rel="noopener"{E("contact.phone", "site")}>{PHONE}</a></li>
          <li><span>Phone</span><a href="tel:{TEL}"{E("contact.phone", "site")}>{PHONE}</a></li>
          <li><span>Email</span><a href="mailto:{MAIL}"{E("contact.email", "site")}>{MAIL}</a></li>
          <li><span>Instagram</span><a href="https://www.instagram.com/{INSTA}/" target="_blank" rel="noopener">@<span{E("contact.instagram", "site")}>{INSTA}</span></a></li>
          <li><span>Find us</span><a href="{MAPS}" target="_blank" rel="noopener">Caffeine Villa Road, Varadoor, Kaniyambetta, Wayanad, Kerala 673591</a></li>
        </ul>
      </div>
    </div>
  </section>
</main>

<footer class="foot">
  <img src="assets/logo/logo.svg" alt="" width="64" height="64" loading="lazy">
  <p class="foot-name">Caffeine Villas</p>
  <p class="foot-line">Estd. 2019 &#183; Wayanad, Kerala</p>
</footer>

{dock()}

<script type="module" src="js/smooth.js"></script>
<!-- around.js before main.js: on a phone it shortens the Around section, and that must be done before main.js takes a
     link to a section further down (#contact) there -->
<script type="module" src="js/around.js"></script>
<script type="module" src="js/main.js"></script>
<script type="module" src="js/content.js"></script>
<script type="module" src="js/properties.js"></script>
<script type="module" src="js/nav.js"></script>
<script type="module" src="js/reviews.js"></script>
</body>
</html>
'''

# ---------- what search engines and link previews read ----------
SITE_URL = "https://caffeinevilla.in/"
REPO = "caffeinevilla/caffeinevilla.github.io@master"      # the repository that serves the site; the gallery lists its photo folders
ROBOTS = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
STAY_ID = SITE_URL + "#stay"
KIND = {"heritage": "House", "crater": "House", "beans": "Accommodation"}
FEATURES = ["Swimming pool", "Campfire on request", "Barbecue on request", "Home-cooked vegetarian breakfast on request", "Plantation walk",
            "Children's play area", "Wifi", "Hot water", "Free parking", "Caretaker on site", "Board games", "Kitchen for light cooking"]
plain = lambda v: v.replace("&amp;", "&")
photo_url = lambda name: f'{SITE_URL}img/photos/{name}-{max(MAN[name]["widths"])}.webp'


def place(h):
    """A home as schema.org data: only what the page itself states."""
    beds, baths, guests = (int(v) for v, _ in h["facts"])
    return {"@type": KIND[h["id"]], "@id": f'{SITE_URL}{h["id"]}.html#home', "name": h["name"], "url": f'{SITE_URL}{h["id"]}.html',
            "description": plain(h["text"]), "image": photo_url(h["photo"]), "numberOfBedrooms": beds, "numberOfBathroomsTotal": baths,
            "occupancy": {"@type": "QuantitativeValue", "maxValue": guests, "unitText": "guests"}, "petsAllowed": False}


def ld(graph):
    """The structured-data block. No ratings in it: the stars on the page are Google's, and search engines only accept
    ratings a site collected itself."""
    return ('<script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1)
            + "\n  </script>")


def stay():
    home = PLACES["home"]
    return [{"@type": "WebSite", "@id": SITE_URL + "#site", "url": SITE_URL, "name": "Caffeine Villas", "alternateName": "Caffeine Villa", "inLanguage": "en-IN", "publisher": {"@id": STAY_ID}},
            {"@type": "LodgingBusiness", "@id": STAY_ID, "name": "Caffeine Villas", "alternateName": "Caffeine Villa", "slogan": "Where every morning is a fresh brew", "description": plain(COPY["meta_desc"]), "url": SITE_URL,
             "image": [SITE_URL + "assets/share.jpg"] + [photo_url(h["photo"]) for h in HOMES], "logo": SITE_URL + "assets/icons/icon-512.png",
             "telephone": TEL, "email": CONTACT["email"],
             "address": {"@type": "PostalAddress", "streetAddress": "Caffeine Villa Road, Varadoor", "addressLocality": "Kaniyambetta, Wayanad",
                         "addressRegion": "Kerala", "postalCode": "673591", "addressCountry": "IN"},
             "geo": {"@type": "GeoCoordinates", "latitude": home["lat"], "longitude": home["lon"]}, "hasMap": MAPS, "containedInPlace": {"@type": "AdministrativeArea", "name": "Wayanad, Kerala"},
             "sameAs": [f"https://www.instagram.com/{CONTACT['instagram']}/"], "foundingDate": "2019", "checkinTime": "12:00", "checkoutTime": "10:00",
             "petsAllowed": False, "numberOfRooms": sum(int(h["facts"][0][0]) for h in HOMES),
             "amenityFeature": [{"@type": "LocationFeatureSpecification", "name": f, "value": True} for f in FEATURES],
             "containsPlace": [place(h) for h in HOMES]}]


def head(s):
    """Set what is above <main> in index.html: the title, the descriptions, the search and link-preview tags, the
    structured data, the two welcome lines and the day and night hints."""
    q = lambda v: v.replace('"', "&quot;")
    s = re.sub(r'\n  <meta name="robots"[^>]*>', "", s)
    s = re.sub(r'\n  <meta property="og:locale"[^>]*>', "", s)
    subs = ((r"<title>.*?</title>", f'<title>{COPY["meta_title"]}</title>'),
            (r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{q(COPY["meta_desc"])}">\n  <meta name="robots" content="{ROBOTS}">'),
            (r'<meta property="og:site_name" content="[^"]*">', '<meta property="og:site_name" content="Caffeine Villas">\n  <meta property="og:locale" content="en_IN">'),
            (r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{q(COPY["meta_title"])}">'),
            (r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{q(COPY["og_desc"])}">'),
            (r'<script type="application/ld\+json">.*?</script>', ld(stay())),
            (r'<link rel="preload" as="image" href="img/opening/day\.webp" type="image/webp"[^>]*>',
             '<link rel="preload" as="image" href="img/opening/day.webp" type="image/webp" fetchpriority="high">'),
            (r'(<div class="welcome" id="welcome">\s*)<p class="kicker"[^>]*>.*?</p>', lambda m: f'{m.group(1)}<p class="kicker"{E("welcome_kicker")}>{COPY["welcome_kicker"]}</p>'),
            (r'<p class="welcome-line"[^>]*>.*?</p>', lambda m: f'<p class="welcome-line"{E("welcome_line")}>{COPY["welcome_line"]}</p>'),
            # the four day and night hints (one shows at a time: by pointer type and by which photo is up)
            *((rf'(<span class="sky-h" data-k="{k}")[^>]*>.*?</span>',
               lambda m, key="hint_" + k.replace("-", "_"): f'{m.group(1)}{E(key)}>{COPY[key]}</span>')
              for k in ("night-click", "night-hold", "day-click", "day-hold")))
    for pat, new in subs:
        s, n = re.subn(pat, new if callable(new) else (lambda m, new=new: new), s, count=1, flags=re.S)
        assert n == 1, pat
    return s


# ---------- around.html: every place, with the compass, filtered by direction or by type ----------
def chips(mode, values, labels, keys, count):
    """One row of filter chips: All, then a chip per value with how many places it has."""
    total = len(LOCAL)
    out = [f'<button type="button" class="chip" data-v="" aria-pressed="true"><span{E("around_all")}>{COPY["around_all"]}</span><i>{total}</i></button>']
    for v, label, key in zip(values, labels, keys):
        out.append(f'<button type="button" class="chip" data-v="{v}" aria-pressed="false"><span{E(key)}>{label}</span><i>{count(v)}</i></button>')
    name = "Directions" if mode == "area" else "Types of place"
    return f'<div class="chips" data-mode="{mode}" role="group" aria-label="{name}"{"" if mode == "area" else " hidden"}>{"".join(out)}</div>'


def page_dock():
    """The bottom nav of around.html: the main page's five items, linking back to its sections; Around is this page."""
    item = lambda href, key, label, now=False: (f'<a class="dock-i{" now" if now else ""}" href="{href}"{" aria-current=\"page\"" if now else ""}>'
                                                f'<svg viewBox="0 0 24 24" aria-hidden="true">{ICON[key]}</svg><span>{label}</span></a>')
    picks = "".join(f'<a class="pick" href="{h["id"]}.html"><svg viewBox="0 0 100 100" aria-hidden="true">{HOME_ICON[h["id"]]}</svg><span>{h["name"]}</span></a>'
                    for h in HOMES)
    return f'''<nav class="dock" id="dock" aria-label="Go to" data-show-at="0">
  {item("./", "home", "Home")}
  {item("./#amenities", "amenities", "Amenities")}
  <div class="dock-mid">
    <div class="dock-pick" id="dock-pick">{picks}</div>
    <a class="dock-homes" href="./#homes" role="button" aria-expanded="false" aria-controls="dock-pick"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON["homes"]}</svg><span>Homes</span></a>
  </div>
  {item("#top", "around", "Around", True)}
  {item("./#contact", "contact", "Contact")}
</nav>'''


def around_page():
    q = lambda v: plain(v).replace("&", "&amp;").replace('"', "&quot;")
    url = SITE_URL + "around.html"
    title, desc = COPY["around_page_title"], COPY["around_page_desc"]
    data = ld([{"@type": "BreadcrumbList", "itemListElement": [
                   {"@type": "ListItem", "position": 1, "name": "Caffeine Villas", "item": SITE_URL},
                   {"@type": "ListItem", "position": 2, "name": plain(title), "item": url}]},
               {"@type": "ItemList", "name": plain(title), "itemListElement": [
                   {"@type": "ListItem", "position": i, "item": {"@type": "Place", "name": p["name"], "description": p["note"],
                                                                 "geo": {"@type": "GeoCoordinates", "latitude": p["lat"], "longitude": p["lon"]}}}
                   for i, p in enumerate(LOCAL, 1)]}])
    by_area = chips("area", WAYS, [PILL[w] for w in WAYS], ["around_pills.%d" % k for k in range(len(WAYS))],
                    lambda v: sum(p["area"] == v for p in LOCAL))
    by_kind = chips("kind", KINDS, [KIND_LABEL[k] for k in KINDS], ["kind_labels.%d" % k for k in range(len(KINDS))],
                    lambda v: sum(p["kind"] == v for p in LOCAL))
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{title}</title>
  <meta name="description" content="{q(desc)}">
  <meta name="robots" content="{ROBOTS}">
  <meta name="theme-color" content="#03220a">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Caffeine Villas">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="{q(title)}">
  <meta property="og:description" content="{q(desc)}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="https://caffeinevilla.in/assets/share.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The Heritage house at Caffeine Villas, with the logo and name">
  <meta name="twitter:card" content="summary_large_image">
  {data}
  <link rel="icon" href="assets/icons/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="assets/logo/favicon.svg">
  <link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">
  <link rel="manifest" href="site.webmanifest">
  <link rel="preload" as="font" href="assets/fonts/marcellus-regular.woff2" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="css/fonts.css">
  <link rel="stylesheet" href="css/tokens.css">
  <link rel="stylesheet" href="css/main.css">
  <link rel="stylesheet" href="css/content.css">
  <link rel="stylesheet" href="css/scroll.css">
  <!-- without JavaScript: everything in place, the full list, no filter -->
  <noscript><style>
    .reveal {{ opacity: 1; transform: none; }}
    .compass .ring {{ opacity: .8; transform: none; }} .compass .spoke {{ stroke-dashoffset: 0; }} .compass .pin-in {{ transform: none; }}
    .dock {{ transform: translate(-50%, 0); }}
  </style></noscript>
</head>
<body class="around-page has-dock">

<header class="site-header page-top">
  <a class="brand" href="./" aria-label="Caffeine Villas, the main page"><img class="brand-logo" src="assets/logo/logo.svg" alt="" width="40" height="39"><span class="wordmark">Caffeine Villas</span></a>
  <a class="wa" href="{WHATSAPP}" rel="noopener">WhatsApp</a>
</header>

<!-- Every place around the estate: the compass (pinned at the top on a phone, beside the list on a wide screen) and the
     list. Chips filter the list by direction or by type and light the matching pins; a pin brings its row into view,
     a row lights its pin (js/around.js). The places come from data/places.json, the words from tools/copy.json. -->
<main id="top">
  <section class="around around-full" id="around">
    <div class="around-head reveal">
      <a class="back" href="./#around"><b aria-hidden="true">&#8592;</b><span{E("around_back")}>{COPY["around_back"]}</span></a>
      <p class="kicker"{E("around_kicker")}>{COPY["around_kicker"]}</p>
      <h1{E("around_h2")}>{COPY["around_h2"]}</h1>
      <p class="lede"{E("around_lede")}>{COPY["around_lede"]}</p>
    </div>
    <div class="around-map reveal">
      {compass()}
      <div class="around-filter" hidden>
        <div class="switch" role="group" aria-label="Filter the places">
          <button type="button" data-mode="area" aria-pressed="true"{E("around_by_area")}>{COPY["around_by_area"]}</button><button type="button" data-mode="kind" aria-pressed="false"{E("around_by_kind")}>{COPY["around_by_kind"]}</button>
        </div>
        {by_area}
        {by_kind}
      </div>
    </div>
    <div class="around-list">
      {areas()}
      {arrive()}
      <p class="note reveal">Distances are by road from the estate. Driving times are for a clear road, so allow a little more.</p>
      <p class="map-cap reveal">Rings are straight-line distance. The list gives distance by road.</p>
      <p class="around-links reveal"><a class="link" href="{MAPS}" target="_blank" rel="noopener">Open in Google Maps</a><a class="link" href="./#around"{E("around_back")}>{COPY["around_back"]}</a></p>
    </div>
  </section>
</main>

<footer class="foot">
  <img src="assets/logo/logo.svg" alt="" width="64" height="64" loading="lazy">
  <p class="foot-name">Caffeine Villas</p>
  <p class="foot-line">Estd. 2019 &#183; Wayanad, Kerala</p>
</footer>

<!-- the bottom nav: the main page's sections, the three homes behind the middle button (js/tournav.js) -->
{page_dock()}

<script type="module" src="js/smooth.js"></script>
<script type="module" src="js/content.js"></script>
<script type="module" src="js/around.js"></script>
<script type="module" src="js/tournav.js"></script>
</body>
</html>
'''


if __name__ == "__main__":
    s = io.open(HTML, encoding="utf-8").read()
    a = s.index('<main id="top">')
    io.open(HTML, "w", encoding="utf-8", newline="\n").write(head(s[:a]) + MAIN)
    print("main written,", len(MAIN), "chars")
    page = around_page()
    io.open(os.path.join(HERE, "..", "around.html"), "w", encoding="utf-8", newline="\n").write(page)
    print("around.html written,", len(page), "chars")
