"""Generate the <main> block of index.html and splice it in, and set the words above it (title, link preview,
the two lines under the logo).

The words: tools/copy.json holds every sentence of the main page; tools/tours.json holds the homes' own pages.
Edit the words there, then run tools/build_tour.py and this script.

Order: the estate (drone photo, text) -> Heritage -> Crater -> Beans -> amenities -> around -> contact -> footer.
Around Wayanad is built from data/places.json (distances and drive times looked up once; edit a place's note there).
Each home opens with a pinned screen where a drawn icon turns into its photo (js/properties.js), followed by its text
and a strip of photos to swipe through.

Usage: python tools/build_content.py   (from the site folder). Do not hand-edit the <main> block; edit this file.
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
# Marks an element whose words come straight from one entry of copy.json, so the admin editor (admin/ beside the site
# folder) can edit it in place and save the change back to that entry. Visitors see no difference.
E = lambda key: f' data-cms="copy:{key}"'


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
         facts=[("3", "bedrooms"), ("3", "bathrooms"), ("10", "guests")],
         shots=[("h-front", "Front", "Heritage from the stone forecourt: veranda, pavilion and bedroom wing"),
                ("h-pavilion", "Pavilion", "Inside the pavilion, looking to the carved main door"),
                ("h-veranda", "Veranda", "The veranda with its timber slat screen and red-oxide floor"),
                ("h-back", "Back", "The back of Heritage: the campfire court and the wings mural, through the leaves"),
                ("h-bed3", "Bedroom", "A Heritage bedroom with a double bed, timber ceiling and carved shutter window"),
                ("h-bed1", "Bedroom", "A Heritage bedroom with a maroon wall and timber ceiling"),
                ("h-bunk", "Bunk room", "The Heritage bunk room"),
                ("h-bath", "Bathroom", "A Heritage bathroom with a shower, tan tiles and a timber ceiling")]),
    dict(id="crater", name="Crater", line=COPY["crater_line"], photo="c-fire", photo_alt="A campfire burning in Crater's fire-pit ring at night",
         text=COPY["crater_text"],
         facts=[("2", "bedrooms"), ("2", "bathrooms"), ("11", "guests")],
         shots=[("c-lawn", "Lawn", "Crater's lawn and fire-pit ring through banana leaves, a woman in yellow walking across, the porch behind"),
                ("c-back", "Back", "The back of Crater: its porch and the round campfire ring in the lawn"),
                ("c-porch", "From the porch", "Looking out from Crater's porch to the campfire ring and plantation"),
                ("c-hall", "Sunken hall", "The sunken hall: two beds in a railed pit under a timber ceiling"),
                ("c-hall2", "From above", "The sunken hall seen from above"),
                ("c-bed2", "Bedroom", "Crater's second bedroom, with an arched blue niche"),
                ("c-bath", "Bathroom", "A Crater bathroom")]),
    dict(id="beans", name="Beans", line=COPY["beans_line"], photo="b-front", photo_alt="Beans: two gabled two-storey blocks joined by an open link",
         text=COPY["beans_text"],
         facts=[("8", "bedrooms"), ("8", "bathrooms"), ("16", "guests")],
         shots=[("b-setting", "In its setting", "Beans among arecanut palms, with the play area in front"),
                ("b-night", "At night", "Beans lit up at night"),
                ("b-room1", "Room", "A Beans room with a slatted green wall panel"),
                ("b-room2", "Room", "A Beans room with a textured green wall"),
                ("b-sitout", "Sit-out", "A ground-floor sit-out at night under pendant lamps"),
                ("b-bath", "Bathroom", "A Beans en-suite bathroom")]),
]


def home(h):
    cards = "\n".join(
        f'        <figure class="snap{" tall" if MAN[n]["h"] > MAN[n]["w"] else ""}">{img(n, alt, "(min-width: 900px) min(51vw, 840px), 87vw")}<figcaption>{label}</figcaption></figure>'
        for n, label, alt in h["shots"])
    facts = "".join(f"<li><b>{v}</b><span>{k}</span></li>" for v, k in h["facts"])
    # a home that has its own tour page (tools/build_tour.py) gets a way in
    has_tour = os.path.exists(os.path.join(HERE, "..", h["id"] + ".html"))
    # it sits beside the home's name on the photo and appears once the icon has finished turning into the photo
    tour = f'<a class="prop-go" href="{h["id"]}.html" target="_blank" rel="noopener">See inside {h["name"]}<span aria-hidden="true">&#8594;</span></a>' if has_tour else ""
    return f'''  <!-- {h["name"]}: a drawn icon turns into its photo, then the text and photos -->
  <section class="prop" id="home-{h["id"]}" data-prop="{h["id"]}" aria-label="{h["name"]}">
    <div class="prop-stage">
      {img(h["photo"], h["photo_alt"], "100vw", cls="prop-photo")}
      <svg class="prop-lines" aria-hidden="true"></svg>
      <div class="prop-title">
        <p class="kicker"{E(h["id"] + "_line")}>{h["line"]}</p>
        <div class="prop-name"><h2>{h["name"]}</h2>{tour}</div>
      </div>
      <p class="prop-more" aria-hidden="true">More below<svg viewBox="0 0 14 20"><path d="M7 1v17M1.5 12.5 7 18l5.5-5.5"/></svg></p>
    </div>
  </section>
  <section class="prop-body" aria-label="{h["name"]} details">
    <div class="prop-text reveal">
      <p class="panel-copy"{E(h["id"] + "_text")}>{h["text"]}</p>
      <ul class="facts">{facts}</ul>
    </div>
    <div class="strip-wrap reveal">
      <div class="strip" tabindex="0" aria-label="{h["name"]} photos. Swipe or use the arrow keys.">
{cards}
      </div>
      <div class="strip-nav"><button type="button" class="strip-btn" data-dir="-1" aria-label="Previous photo">&#8592;</button><span class="strip-count" aria-hidden="true"></span><button type="button" class="strip-btn" data-dir="1" aria-label="Next photo">&#8594;</button></div>
    </div>
  </section>'''


AMENITIES = COPY["amenities"]

# ---------- around Wayanad: a compass of places, numbered to match the list ----------
PLACES = json.load(io.open(os.path.join(HERE, "..", "data", "places.json"), encoding="utf-8"))
# Places that lie the same way from the estate, and near each other, are listed together: clockwise from north, and
# within a group in the order you reach them going out. The numbers on the compass follow the same order.
AREAS = [("North", "Towards Mananthavady and the Kabini", ["Panamaram", "Mananthavady", "Kuruvadweep", "Thirunelli Temple", "Tholpetty"]),
         ("East", "Towards Sulthan Bathery", ["Sulthan Bathery", "Muthanga"]),
         ("South-east", "Around Ambalavayal", ["Karapuzha Dam", "Wayanad Heritage Museum", "Edakkal Caves", "Meenmutty Falls"]),
         ("South", "Kalpetta and Meppadi", ["Kalpetta", "Soochipara Falls", "Chembra Peak"]),
         ("West and south-west", "Banasura, Vythiri and the ghat", ["Banasura Sagar Dam", "Pookode Lake", "Lakkidi View Point"])]
AREAS = [(way, sub, names) for (way, _, names), sub in zip(AREAS, COPY["area_subheads"])]
BY_NAME = {p["name"]: p for p in PLACES["places"]}
LOCAL = [BY_NAME[n] for _, _, names in AREAS for n in names]
assert {p["name"] for p in LOCAL} == {p["name"] for p in PLACES["places"] if p["kind"] != "arrival"}, "a place is missing from AREAS"
ARRIVE = sorted((p for p in PLACES["places"] if p["kind"] == "arrival"), key=lambda p: p["km"])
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
    for i, p in enumerate(LOCAL, 1):
        x, y = xy(p["bearing"], p["straight_km"])
        out.append(f'<line class="spoke" data-i="{i}" x1="{C}" y1="{C}" x2="{x:.1f}" y2="{y:.1f}" pathLength="1" style="--d:{.25 + i * .05:.2f}s"/>')
    for i, p in enumerate(LOCAL, 1):
        x, y = xy(p["bearing"], p["straight_km"])
        out.append(f'<g class="pin" data-i="{i}" transform="translate({x:.1f} {y:.1f})"><g class="pin-in" style="--d:{.45 + i * .05:.2f}s">'
                   f'<circle r="12.5"/><text y="4.3" text-anchor="middle">{i}</text></g><title>{p["name"]}, {p["km"]} km by road</title></g>')
    out.append(f'<g class="here" transform="translate({C} {C})"><circle r="21"/><path d="M-11 1 L0 -10 L11 1 M-8 -1.5 V10 H8 V-1.5 M5 -5.5 V-10"/></g>')
    out.append("</svg>")
    return "".join(out)


def areas():
    out, first = [], 1
    for way, where, names in AREAS:
        out.append(f'<div class="area"><h3 class="reveal"><b>{way}</b>{where}</h3>'
                   f'<ol class="places" start="{first}">{place_rows([BY_NAME[n] for n in names], True, first)}</ol></div>')
        first += len(names)
    return "\n      ".join(out)


def place_rows(places, numbered, first=1):
    rows = []
    for i, p in enumerate(places, first):
        n = f'<span class="pl-n">{i}</span>' if numbered else ""
        di = f' data-i="{i}"' if numbered else ""
        rows.append(f'<li class="reveal"{di}>{n}<span class="pl-name">{p["name"]}<small>{p["note"]}</small></span>'
                    f'<span class="pl-d"><b>{p["km"]} km</b><small>about {dur(p["min"])}</small></span></li>')
    return "".join(rows)


# ---------- the bottom nav ----------
# Home at the left end, contact at the right, the three homes behind the button in the middle (js/nav.js opens the
# picker; without scripts it is a plain link to the first home).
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
    picks = "".join(f'<a class="pick" href="#home-{h["id"]}" data-prop="{h["id"]}"><svg viewBox="0 0 100 100" aria-hidden="true">{HOME_ICON[h["id"]]}</svg><span>{h["name"]}</span></a>'
                    for h in HOMES)
    return f'''<nav class="dock" id="dock" aria-label="Go to">
  {item("#top", "home", "Home")}
  {item("#amenities", "amenities", "Amenities")}
  <div class="dock-mid">
    <div class="dock-pick" id="dock-pick">{picks}</div>
    <a class="dock-homes" href="#home-heritage" role="button" aria-expanded="false" aria-controls="dock-pick"><svg viewBox="0 0 24 24" aria-hidden="true">{ICON["homes"]}</svg><span>Homes</span></a>
  </div>
  {item("#around", "around", "Around")}
  {item("#contact", "contact", "Contact")}
</nav>'''


# ---------- contact ----------
PHONE, MAIL, INSTA = "+91 91081 21723", "caffeinevilla@gmail.com", "caffeine_villa"
WHATSAPP = "https://api.whatsapp.com/send?phone=919108121723"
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

{chr(10).join(home(h) for h in HOMES)}

  <!-- Amenities -->
  <section class="amenities" id="amenities">
    <div class="amenities-text reveal">
      <p class="kicker"{E("amen_kicker")}>{COPY["amen_kicker"]}</p>
      <h2{E("amen_h2")}>{COPY["amen_h2"]}</h2>
      <ul class="amen">{"".join(f"<li{E(f'amenities.{i}')}>{a}</li>" for i, a in enumerate(AMENITIES))}</ul>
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

  <!-- Around Wayanad: the compass stays in view while the list scrolls; numbers on it match the list -->
  <section class="around" id="around">
    <div class="around-head reveal">
      <p class="kicker"{E("around_kicker")}>{COPY["around_kicker"]}</p>
      <h2{E("around_h2")}>{COPY["around_h2"]}</h2>
      <p class="lede"{E("around_lede")}>{COPY["around_lede"]}</p>
    </div>
    <div class="around-map reveal">
      {compass()}
      <p class="map-cap">Rings are straight-line distance. The list gives distance by road.</p>
      <a class="link" href="{MAPS}" target="_blank" rel="noopener">Open in Google Maps</a>
    </div>
    <div class="around-list">
      {areas()}
      <div class="arrive">
        <h3 class="reveal">Getting here</h3>
        <ul class="places">{place_rows(ARRIVE, False)}</ul>
      </div>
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
          <li><span>WhatsApp</span><a href="{WHATSAPP}" target="_blank" rel="noopener">{PHONE}</a></li>
          <li><span>Phone</span><a href="tel:+919108121723">{PHONE}</a></li>
          <li><span>Email</span><a href="mailto:{MAIL}">{MAIL}</a></li>
          <li><span>Instagram</span><a href="https://www.instagram.com/{INSTA}/" target="_blank" rel="noopener">@{INSTA}</a></li>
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

<script type="module" src="js/main.js"></script>
<script type="module" src="js/content.js"></script>
<script type="module" src="js/properties.js"></script>
<script type="module" src="js/stops.js"></script>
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
             "telephone": "+919108121723", "email": MAIL,
             "address": {"@type": "PostalAddress", "streetAddress": "Caffeine Villa Road, Varadoor", "addressLocality": "Kaniyambetta, Wayanad",
                         "addressRegion": "Kerala", "postalCode": "673591", "addressCountry": "IN"},
             "geo": {"@type": "GeoCoordinates", "latitude": home["lat"], "longitude": home["lon"]}, "hasMap": MAPS, "containedInPlace": {"@type": "AdministrativeArea", "name": "Wayanad, Kerala"},
             "sameAs": [f"https://www.instagram.com/{INSTA}/"], "foundingDate": "2019", "checkinTime": "12:00", "checkoutTime": "10:00",
             "petsAllowed": False, "numberOfRooms": sum(int(h["facts"][0][0]) for h in HOMES),
             "amenityFeature": [{"@type": "LocationFeatureSpecification", "name": f, "value": True} for f in FEATURES],
             "containsPlace": [place(h) for h in HOMES]}]


def head(s):
    """Set what is above <main> in index.html: the title, the descriptions, the search and link-preview tags, the
    structured data and the two lines under the logo."""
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
            (r'<p class="welcome-line"[^>]*>.*?</p>', lambda m: f'<p class="welcome-line"{E("welcome_line")}>{COPY["welcome_line"]}</p>'))
    for pat, new in subs:
        s, n = re.subn(pat, new if callable(new) else (lambda m, new=new: new), s, count=1, flags=re.S)
        assert n == 1, pat
    return s


if __name__ == "__main__":
    s = io.open(HTML, encoding="utf-8").read()
    a = s.index('<main id="top">')
    io.open(HTML, "w", encoding="utf-8", newline="\n").write(head(s[:a]) + MAIN)
    print("main written,", len(MAIN), "chars")
