# Caffeine Villas website

The website of Caffeine Villas, a coffee estate in Wayanad, Kerala, with three homes for guests: Heritage, Crater and Beans.
It is a static site with no build server: GitHub Pages serves the files in this repository as they are.

This file is the guide for anyone, person or AI, who changes the site. Read it before editing.

## Where the site lives

| What | Where |
|---|---|
| The live site | https://caffeinevilla.in/ , served from `caffeinevilla/caffeinevilla.github.io`, branch `master` |
| Where changes are made | a fork of that repository; each change goes to the live repository as a pull request that the owner accepts |
| A copy for trying things out | https://es-d3v.github.io/ (`es-d3v/es-d3v.github.io`). Its pages are marked `noindex` and it has no `CNAME`; otherwise it is the same site |

## What is in the repository

```
index.html                 the main page                                   GENERATED (see "Changing the words")
heritage.html              Heritage's own page: a film with parts, details  GENERATED
crater.html, beans.html    the same for Crater and Beans                    GENERATED
around.html                every place around the estate: compass, list, filters  GENERATED (by build_content.py)
404.html                   shown for a missing page
CNAME                      the custom domain (live repository only)
robots.txt, sitemap.xml    for search engines (the sitemap is in the live repository only)
site.webmanifest           name, colours and icons for "add to home screen"
.nojekyll                  tells GitHub Pages to serve the files untouched

css/                       styles: tokens (colours, fonts), main (opening), content (main page), tour (home pages), gallery, scroll
js/                        scripts, plain ES modules, no bundler
  main.js                  the opening: the loader, the logo opening out into the day photo, the day and night switch
                           (to check it: ?nv=0..1 freezes the day and night change; ?spot=0 turns the spotlight off,
                           ?spot=x,y freezes it there (fractions of the photo), ?spotgl=0 draws it without WebGL)
  spotlight.js             desktop only: the other photo (night by day, day by night) shown round the mouse pointer
  progress.js              what the loader counts (requests done, data received) and its coffee beans
  properties.js            each home's icon turning into its photo (the cards on the main page: on hover, or on a phone as
                           the card scrolls up past the lower third; the intro on a home page)
  smooth.js                smooth wheel scrolling, and the glide to a section
  lock.js                  holds the scroll while a home page's intro plays
  nav.js, tournav.js       the bottom navigation (main page; home pages and around.html)
  tour.js, loader.js       the film player and the loader on the home pages
  gallery.js               the full photo gallery on the home pages
  reviews.js               the testimonials (see below)
  content.js               reveals, photo strips
  around.js                the compass and its list: the place card on a phone (main page), the filters (around.html)
data/reviews.json          the testimonials: EDIT THIS FILE to change them
data/places.json           the places in "Around Wayanad": distance, drive time and a one-line note each
img/opening/               the day and night photo of the opening
img/photos/                every photo on the pages, as <name>-<width>.webp; manifest.json lists their sizes
assets/                    fonts, icons, the logo, the share image, the three films (assets/video)
gallery/                   the full galleries: ADD OR REMOVE PHOTOS HERE (see gallery/README.md)
tools/                     the generators and the words they print (see below)
```

## What can be changed directly, and what is generated

**Change directly, no rebuild:**
- `data/reviews.json`: the testimonials.
- `gallery/<home>/<category>/`: photos in the full galleries. `gallery/README.md` explains the folders, sizes and file names.
- `css/` and `js/`.

**Generated: do not edit these by hand, the next rebuild overwrites them:**
- `heritage.html`, `crater.html`, `beans.html`, `around.html`, whole files.
- `index.html`: everything from `<main id="top">` to the end, and in the `<head>` the title, the descriptions, the
  `robots` tag, the Open Graph tags, the structured data, the two welcome lines (`.welcome`) and the four day and night hints (`.sky-h`).
  The rest of the top of `index.html` (the header, the opening section) is edited by hand.

## Changing the words

The site admin (`admin/`, kept outside this repository) edits these files on the pages themselves and saves them as a
pull request; `.github/workflows/rebuild-pages.yml` then rebuilds the pages on that branch. The parts it may change are
marked in the pages with `data-cms...` attributes; leave those in place. By hand, every sentence on the site is in two
files:

- `tools/copy.json`: the main page. Title and descriptions, the lines under the logo, the estate text, each home's line
  (on its card) and paragraph (shown on the home's own page), amenities, the "Around" headings, the contact line. A
  card's numbers (bedrooms, bathrooms, guests) are the `facts` in `HOMES`, in `build_content.py`.
- `tools/tours.json`: the three home pages. For each home: `title` and `desc` (search and link previews), `peek`, and
  the `parts` of its film. Each part has a `name`, a `head` (the line over the film), `chips` (short facts) and
  `points` (the details). Then `included` and `know` (the "Good to know" list). `clips` and `poster` describe how the
  film was cut and must not be changed without the original videos. `short` is the label on the film bar; keep it short.

After editing either file, rebuild the pages from the repository's top folder:

```
python tools/build_tour.py       # writes heritage.html, crater.html, beans.html
python tools/build_content.py    # writes index.html and around.html
python tools/serve.py 8123 .     # preview at http://localhost:8123/
```

`build_content.py` needs only Python 3.12 or later. `build_tour.py` also needs `pip install opencv-python numpy pillow`
(it reads each film to find where its parts start, and saves them in `tools/tour-cuts.json`). When only words changed,
`python tools/build_tour.py --text` uses the saved cuts and needs nothing installed. Run `build_tour.py` first: the main
page links to the pages that exist.

Then commit the changed JSON and the regenerated HTML together.

Other data files:
- `data/site.json`: the contact details (phone, email, Instagram; the call and WhatsApp links are made from the phone)
  and each home's photo strip (`shots`: photo name, label, alt text).
- `data/places.json`: the places around Wayanad, each with its `area` (the compass heading it is listed under).

`build_content.py` still holds the homes' facts (`HOMES`), the area order (`WAYS`) and the structured data (`stay()`,
`place()`).

### How the words must read
- They sell the stay, not describe the photo. "Eight rooms, one long table", not "The new building".
- Only facts the owner has given. No invented history, prices, food, wildlife, weather or views.
- Honest about limits: there is no air conditioning, kitchens are for light cooking, the pool is shared by the three homes.
  The "Good to know" lists must keep their meaning.
- No links to booking platforms anywhere. Guests book directly, on WhatsApp.
- Kept exactly: the name "Caffeine Villas", "Estd. 2019", and the tagline "Where every morning is a fresh brew".
- The line under each home's name on its card should fit on one line on a phone: keep it to about 28 characters.

## Testimonials

The "What guests say" section of the main page is filled by `js/reviews.js` from `data/reviews.json` when the page
loads. Nothing about it is written into `index.html`, so changing the file changes the section, with no rebuild.

```json
{
  "rating": "4.8",              the rating on the Google listing
  "count": 612,                 how many reviews it is from
  "asOf": "December 2026",      when those two numbers were read
  "url": "https://www.google.com/maps/place/...",     where "Read the reviews on Google" goes
  "quotes": [
    { "name": "Guest's name", "when": "August 2026", "stars": 5, "text": "The review, in the guest's own words." }
  ]
}
```

- A quote is shown only if its `text` is not empty. `stars` is 1 to 5.
- The cards roll past in a loop, in the order of the file: one row on a wide screen, two rows moving in opposite
  directions on a phone. A wavy line with coffee beans runs behind them. A review too long for its card gets "Read more".
  With reduced motion (or `?rm=1` in the address) nothing rolls and the rows are swiped instead. `?demo=1` shows
  placeholder cards when the file has no text yet.
- If the file cannot be read, the whole section stays hidden.

Rules for the content:
- Every review is a real guest's review from the Google listing, supplied by the owner. Never write one, and never
  shorten, correct or reword one. To drop a review, delete its entry.
- Update `rating`, `count` and `asOf` together, from the listing.
- The rating must not be added to the structured data in the pages: search engines accept only ratings a site
  collected itself.

## Photos

- **Gallery photos** go into `gallery/` folders and show up by themselves (see `gallery/README.md`). The gallery asks
  GitHub for the folder contents (the repository named in the `gallery-source` tag of each home page) and falls back
  to `gallery/index.json` when GitHub does not answer. `tools/github-workflow-gallery-list.yml` keeps that list up to
  date automatically once it is installed as `.github/workflows/gallery-list.yml`; until then, update `index.json`
  when photos are added or removed.
- **Photos on the pages** are in `img/photos/` as `<name>-800.webp` and `<name>-1600.webp`, listed with their pixel
  sizes in `img/photos/manifest.json`. To use a new one, add the files and its manifest entry, then name it in
  `data/site.json` (`shots`) or `tours.json` (`photo`) and rebuild. Photos uploaded in the site admin arrive in
  `admin-uploads/`, and `tools/apply_uploads.py` turns them into these files (the rebuild workflow runs it).
- Rules: photos may be cropped, straightened, relit and cleaned of stray objects, but nothing that is not on the
  property may be added. No photos with recognisable guests, and no readable number plates.
- The original photos and videos, and the scripts that cut them into the sizes used here, are kept by the owner and
  are not in this repository.

## Search engines and link previews

Already in place; keep it that way when changing things:
- Each page has its own title, description and canonical address (from `copy.json` and `tours.json`).
- Open Graph and Twitter tags on every page, with `assets/share.jpg` (1200 x 630) as the preview picture.
- Structured data (JSON-LD) written by the generators: the estate as a `LodgingBusiness` with its address, map position,
  check-in and check-out times and amenities; each home with its bedrooms, bathrooms and guests; each home page's film
  as a `VideoObject`; breadcrumbs. Only facts that are also on the page.
- One `<h1>` per page; every photo has its size in the HTML and a literal description as `alt`.
- `sitemap.xml` lists the four pages and `robots.txt` points to it. If a page is added, add it to the sitemap.
- `tools/` is in the repository for maintenance, not for visitors; `robots.txt` asks search engines to skip it.

## Publishing

GitHub Pages serves the `master` branch of the live repository; a change is live a minute or two after it is merged.
`tools/build_publish.py` is how the owner's working copy is turned into this repository's contents (and into the
trial copy); it is not needed for changes made here.
