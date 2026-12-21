// Caffeine Villas — the main page's loader, opening, hero and the day and night switch.
//
// What happens, in order (the state is on <body> as a class and in window.__cv.state):
//   loading   body.loading   The logo's house fills with coffee beans as the page really loads (js/progress.js).
//   steam     body.loading   The house is full: smoke leaves the chimney and gathers into the logo's steam (1 s).
//   play      body.opening   The opening, 6.2 s by the clock. The house outline splits at the floor and unrolls into
//                            one long line whose ends sweep out across the screen, while the beans break into short
//                            dashes adrift over the whole frame. The line then rises onto the roofline of the house in
//                            the photo, the dashes land as the rest of the drawing, and the day photo comes up under
//                            the lines. A scroll never waits for it: it finishes in 0.6 s.
//   hero      body.opened    The day photo with the name. A click (mouse), a tap (touch) or the #sky
//                            button switches between day and night. Every few seconds a coffee bean is drawn over
//                            the photo, in the other photo (js/spotlight.js). Scrolling on fades the photo and
//                            the name out and brings the welcome lines up. This state stays for good.
// The name, "Estd. 2019" and the tagline are one element (#title) that is on screen throughout: under the logo first
// (pose A), then in its place on the photo (pose B).
//
// For the other scripts:
//   <html class="rm">            reduced motion (the setting, or ?rm=1)
//   <body class="cv-run">        this script has laid the page out for the first time
//   #stage.is-night              the night photo is up
//   document events              cv:state (detail.state), cv:opened (once, when the hero stands), cv:night (detail.night).
//                                When there is no loader (a second visit, a link to a section, reduced motion) the hero
//                                stands, and cv:opened fires, while this script is still starting: a script that loads
//                                later must also look at body.opened (or __cv.state) when it starts.
//   window.__cv                  { state, o, load, night, s, PLAY_S } and, for the old nav, { p, LOGO_P, first, logoY };
//                                for checking: { dashes, line, nv, nvCover, spot }
//
// Every moment can be frozen for checking:
//   ?noloader=1    no loader and no opening: straight to the hero
//   ?load=0.5      the loader frozen at that progress (0..1); it never leaves
//   ?loader=hold   the loader runs on real progress but never leaves
//   ?open=0.5      the opening frozen at that progress (0..1); no loader
//   ?night=1       the hero opens at night (no loader)
//   ?nv=0.5        the hero with the day and night change frozen at that point (0 day .. 1 night; no loader)
//   ?bean=0.55     the hero's coffee bean frozen at that point of its run (0..1; no loader): .05 half A has set out from
//                  the start point, half B not yet; .25 both half drawn, from opposite ends; .46 A whole, B nearly; .5 the
//                  bean full; .55 the hold; .8 both half taken away again (each the way it came); .96 a last bit of B left;
//                  1 nothing. ?seed=3 picks another bean.
//   ?spot=0        no coffee bean
//   ?hint=1        the day and night hint stays visible
//   ?rm=1          the reduced-motion path
import { LOGO_SVG } from './logo-data.js';
import { LINEART } from './lineart-data.js';
import { createProgress, beanFill, setBean, VB, MOUTH } from './progress.js';
import { createSpotlight } from './spotlight.js';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const frac = x => x - Math.floor(x);
const rnd = (i, j = 0) => frac(Math.sin((i + 1) * 12.9898 + j * 78.233) * 43758.5453);   // the same "random" numbers every time
const token = (name, or) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`;

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) root.classList.add('rm');
const num = key => (params.has(key) ? clamp(parseFloat(params.get(key)) || 0) : null);
const fixedLoad = num('load'), fixedOpen = num('open'), fixedNv = reduced ? null : num('nv');
// ?bean=<0..1>: the hero's coffee bean frozen at that point of its run; ?seed=<n>: which bean (a whole number).
const beanFreeze = reduced ? null : num('bean'), beanSeed = params.has('seed') ? parseInt(params.get('seed'), 10) || 0 : null;
const holdLoader = params.get('loader') === 'hold', hintForced = params.has('hint');

const body = document.body, opening = $('#opening'), stage = $('#stage'), card = $('#card');
const day = $('#ph-day'), night = $('#ph-night'), welcome = $('#welcome');
const title = $('#title'), h1 = $('h1', title), estd = $('.estd', title), tagline = $('.tagline', title);
const header = $('#header'), wordmark = $('#wordmark'), slot = $('#logo-slot');
const sky = $('#sky'), hints = $('#sky-hints');
const logo = $('#logo'), canvas = $('#lines'), ctx = canvas.getContext('2d');

logo.innerHTML = LOGO_SVG;
slot.innerHTML = LOGO_SVG.replace(/ (clip-path|mask)="[^"]*"/g, '').replace(/id="/g, 'data-id="');   // static copy for the header: no ids, no clips
const svg = $('svg', logo);
const outline = $('#house-outline', svg), chimney = $('#chimney', svg), steam = $('#steam', svg), steamFade = $('#steam-fade', svg);
$('#liquid', svg).setAttribute('height', 0);
const fill = beanFill(svg), beans = fill.beans;

const GOLD_MARK = token('--gold-mark', '#b0862a'), GOLD_LIGHT = token('--gold-light', '#e7d39a');
const C_GOLD = rgb(token('--gold', '#bb9d4f')), C_LIGHT = rgb(GOLD_LIGHT), C_WHITE = [255, 255, 255];
const HALO = '0 0 5px var(--green), 0 0 5px var(--green), 0 0 10px var(--green), 0 0 16px var(--green)';
const PLAY_S = 5.0;                                // seconds the opening takes
const RUSH_S = .6;                                 // seconds it takes to finish once the page is scrolled
const STEAM_S = 1.0;                               // seconds of smoke between the full house and the opening
const STEAM_TOP = 92, STEAM_BOTTOM = 396;          // vertical span of the steam in the logo, viewBox units
const LAMPS = [[183, 466], [497, 477], [653, 461], [703, 440], [810, 484], [1080, 463]];   // the house's lamps, photo px

let state = 'loading';       // loading | steam | play | hero
let o = 0;                   // the opening's progress, 0..1
let s = 0;                   // the scroll leg, 0..1: how far the page has scrolled through the pinned stretch
let shown = 0;               // the loader's displayed progress, 0..1
let nightOn = false, nightReady = false;
let nv = 0, nvCover = 1;     // the day and night change, 0 (day) .. 1 (night), and the point at which night covers the whole photo
let changing = false;        // a day and night change is running
let spot = null;             // the hero's coffee bean (js/spotlight.js), made when the hero stands
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
function setState(v) { state = v; emit('cv:state', { state: v }); }
window.__cv = {
  get state() { return state; }, get o() { return o; }, get load() { return shown; }, get night() { return nightOn; }, get s() { return s; }, PLAY_S,
  // for checking from the console (stage px): how many dashes and the span of the places they land; where the outline's
  // roof ends (as a fraction of each half, right then left) and where its two free ends reach when it is stretched out
  get dashes() { return G && { n: G.D.n, x: [Math.min(...G.D.p3x), Math.max(...G.D.p3x)], y: [Math.min(...G.D.p3y), Math.max(...G.D.p3y)] }; },
  get line() { return G && { dN: G.dN, ends: G.ends }; },
  get nv() { return nv; }, get nvCover() { return nvCover; },
  get spot() { return spot ? spot.state : { mode: 'off' }; },
  // For the old bottom nav (it shows itself once p passes LOGO_P). The new nav reads state and the scroll instead.
  get p() { return state === 'hero' && window.scrollY > window.innerHeight * .25 ? 1 : 0; }, LOGO_P: .5, first: false, logoY: 0,
};

// ---------- layout ----------
let vw, vh, portrait, full, L, Lh, loaderC, k, span = 0, lampPool = 0, lampMax = 0, G = null;
let photo = { sc: 1, ox: 0, oy: 0 };               // where the photo's pixels are on the stage (object-fit: cover, 50% 62%)
const T = { dy: 0, sA: 1, cs: 1, drop: 0 };        // the title's pose A: shift, scale, the counter-scale that keeps "Estd. 2019" readable,
                                                   // and how far it steps down to make room when the outline stretches
function layout() {
  vw = stage.clientWidth; vh = stage.clientHeight;
  portrait = matchMedia('(orientation: portrait)').matches;                    // the same rule as the stylesheet's portrait block
  full = { x: 0, y: 0, w: vw, h: portrait ? Math.round(vh * .5) : vh };       // portrait: the photo takes the top half
  L = portrait ? Math.min(vw * .62, vh * .38) : Math.min(vh * .42, vw * .4);
  Lh = L * VB.h / VB.w; k = L / VB.w;
  loaderC = { x: (vw - L) / 2, y: vh * (portrait ? .40 : .42) - Lh / 2 };
  logo.style.width = L + 'px';
  logo.style.transform = `translate(${loaderC.x}px, ${loaderC.y}px)`;
  card.style.width = full.w + 'px'; card.style.height = full.h + 'px';
  span = reduced ? 0 : opening.offsetHeight - window.innerHeight;

  const sc = Math.max(full.w / LINEART.w, full.h / LINEART.h);
  photo = { sc, ox: full.x + (full.w - LINEART.w * sc) * .5, oy: full.y + (full.h - LINEART.h * sc) * .62 };
  LAMPS.forEach(([x, y], i) => {
    card.style.setProperty(`--l${i + 1}x`, (photo.ox + x * sc).toFixed(1) + 'px');
    card.style.setProperty(`--l${i + 1}y`, (photo.oy + y * sc).toFixed(1) + 'px');
  });
  lampPool = full.w * .07; lampMax = Math.hypot(full.w, full.h) * 1.2;
  // nvCover: how far the change has run when the pools first cover the whole photo. The point of the card's edges that
  // is furthest from any lamp must lie inside the solid part of a pool (55% of its radius). Night to day starts there.
  let need = 0;
  for (let i = 0; i <= 8; i++) {
    for (const [x, y] of [[full.w * i / 8, 0], [full.w * i / 8, full.h], [0, full.h * i / 8], [full.w, full.h * i / 8]]) {
      let near = 1e9;
      for (const [lx, ly] of LAMPS) near = Math.min(near, Math.hypot(x - photo.ox - lx * sc, y - photo.oy - ly * sc));
      need = Math.max(need, near);
    }
  }
  const rCover = need / .55, unEase = y => (y < .5 ? Math.cbrt(y / 4) : 1 - Math.cbrt(2 * (1 - y)) / 2);   // easeInOut, backwards
  nvCover = rCover >= lampMax ? 1 : .35 + .65 * unEase(clamp((rCover - lampPool) / (lampMax - lampPool)));
  if (spot) spot.layout();

  // The title's two poses. Pose B is where the stylesheet puts it; pose A is measured against that.
  const was = title.style.transform;
  title.style.transform = 'none';
  const rem = parseFloat(getComputedStyle(root).fontSize) || 16, iw = window.innerWidth;
  T.sA = clamp(.036 * iw, 1.5 * rem, 2.9 * rem) / parseFloat(getComputedStyle(h1).fontSize);            // the name at the size it has under a logo
  T.cs = Math.max(10, clamp(.01 * iw, .62 * rem, .8 * rem)) / (parseFloat(getComputedStyle(estd).fontSize) * T.sA);
  T.dy = loaderC.y + Lh + 8 - title.offsetTop;
  // The stretched walls fall about as far below the eaves as the roof stands above them, so the ground lines lie
  // lower than the logo's floor. The name steps down by the same amount to stay under them (less, if the screen is short).
  const room = vh - 20 - (loaderC.y + Lh + 8 + (estd.offsetTop + estd.offsetHeight * T.cs) * T.sA);
  T.drop = Math.round(clamp(room, 0, DROP * VB.w * k));
  title.style.transform = was;

  if (state !== 'hero') layoutLines();
}

// ---------- geometry of the opening ----------
let DPR = 1, apexLen = null, floorLen = null, notchR = null, notchL = null, wisps = null, puffSprite = null, linesFor = '';
function allocate(lengths, total) {                // integer counts in proportion to `lengths` that add up to exactly `total`
  const sum = lengths.reduce((a, b) => a + b, 0);
  const raw = lengths.map(l => l / sum * total), n = raw.map(Math.floor);
  const left = total - n.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - n[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => n[i]++);
  return n;
}
function polyLen(p) { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; }
function polyAt(p, d) {
  for (let i = 2; i < p.length; i += 2) {
    const seg = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (d <= seg || i === p.length - 2) { const t = seg ? clamp(d / seg) : 0; return [lerp(p[i - 2], p[i], t), lerp(p[i - 1], p[i + 1], t)]; }
    d -= seg;
  }
  return [p[0], p[1]];
}
// The part of a segment inside a box (Liang-Barsky), or null.
function clipSeg(x1, y1, x2, y2, X0, Y0, X1, Y1) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - X0], [dx, X1 - x1], [-dy, y1 - Y0], [dy, Y1 - y1]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1];
}
// The two steam curls measured from the logo: for each, the centre and half-width at steps from its foot to its tip.
function measureWisps() {
  return [...steam.querySelectorAll('path')].map(el => {
    const len = el.getTotalLength(), pts = [];
    for (let i = 0; i < 400; i++) { const p = el.getPointAtLength(len * i / 400); pts.push([p.x, p.y]); }
    const yTop = Math.min(...pts.map(p => p[1])), yFoot = Math.max(...pts.map(p => p[1])), N = 30, rows = [];
    for (let j = 0; j < N; j++) {
      const y = lerp(yFoot, yTop, j / (N - 1)), near = pts.filter(p => Math.abs(p[1] - y) < (yFoot - yTop) / N);
      const xs = near.length ? near.map(p => p[0]) : [rows[j - 1] ? rows[j - 1].cx : pts[0][0]];
      rows.push({ y, cx: (Math.min(...xs) + Math.max(...xs)) / 2, hw: Math.max(1.5, (Math.max(...xs) - Math.min(...xs)) / 2) });
    }
    return { rows, hwMax: Math.max(...rows.map(r => r.hw)) };
  });
}
// Position on a curl at height h (0 = foot, 1 = tip; beyond 1 it carries on upward).
function wispAt(w, h) {
  const f = clamp(h) * (w.rows.length - 1), i = Math.min(w.rows.length - 2, Math.floor(f)), t = f - i, a = w.rows[i], b = w.rows[i + 1];
  const over = Math.max(0, h - 1) * (w.rows[0].y - b.y);
  return { y: lerp(a.y, b.y, t) - over, cx: lerp(a.cx, b.cx, t), hw: lerp(a.hw, b.hw, t) };
}
function makePuffSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, GOLD_MARK); grad.addColorStop(.45, GOLD_MARK + 'b0'); grad.addColorStop(1, GOLD_MARK + '00');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return c;
}

function layoutLines() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  // Built once per stage size: a resize that leaves the stage as it was (a phone's address bar sliding away while
  // the play runs, the fonts arriving) keeps the dashes and the lines it already has.
  const size = [vw, vh, DPR, portrait, T.drop].join();
  if (G && size === linesFor) return;
  linesFor = size;
  canvas.width = Math.round(vw * DPR); canvas.height = Math.round(vh * DPR);
  const reach = Math.min(vw, vh), { sc, ox, oy } = photo, thin = vw < 700 ? 1.2 : 1.5;
  const centre = [loaderC.x + 658.5 * k, loaderC.y + 780 * k];            // middle of the logo's house

  // --- the logo's house outline -> one long open line -> the roofline of the house in the photo.
  // The outline is cut at the middle of the floor into two halves of 130 points, each running from the roof peak
  // (d = 0) to its own free end on the floor (d = 1). Up to the eave's notch (d <= dN) a half is the roof; beyond it,
  // t runs 0..1 down the wall and along the floor. Every point has three poses:
  //   A  where it is in the logo
  //   S  stretched: the roof stays as it is; the wall and floor unroll into a long ground line that flares out of the
  //      notch, falls about a roof's height and sweeps to the side of the screen, above the name (which has stepped down)
  //   B  on the photo: the roof on the pavilion's gable, the wall and floor along the wing's roof to the end of its eave
  const total = outline.getTotalLength(), wrap = l => (l % total + total) % total;
  if (apexLen == null) {
    let top = 1e9, nearF = 1e9, nearR = 1e9, nearL = 1e9;
    for (let i = 0; i <= 3200; i++) {
      const l = total * i / 3200, pt = outline.getPointAtLength(l);
      const dF = Math.hypot(pt.x - 657.5, pt.y - 1143.5), dR = Math.hypot(pt.x - 1008.5, pt.y - 806.5), dL = Math.hypot(pt.x - 307.5, pt.y - 806.5);
      if (pt.y < top) { top = pt.y; apexLen = l; }                        // the roof peak
      if (dF < nearF) { nearF = dF; floorLen = l; }                       // the middle of the floor
      if (dR < nearR) { nearR = dR; notchR = l; }                         // the notches under the eaves, where the walls begin
      if (dL < nearL) { nearL = dL; notchL = l; }
    }
  }
  const H = 130, rightLen = wrap(floorLen - apexLen), leftLen = total - rightLen;
  const W = 1091 * k, cx = loaderC.x + 658.5 * k, ground = loaderC.y + 1175 * k + T.drop, R = .46 * vw;
  const line = new Float32Array(2 * H * 8);                               // per point: A x y, C x y, B x y, d, t
  const dNs = [], ends = [];
  [[1, rightLen, wrap(notchR - apexLen), LINEART.roofline.right], [-1, leftLen, wrap(apexLen - notchL), LINEART.roofline.left]].forEach(([dir, len, toNotch, [gable, wing]], h) => {
    const dN = toNotch / len, np = outline.getPointAtLength(wrap(apexLen + dir * toNotch));
    const nx = loaderC.x + np.x * k, ny = loaderC.y + np.y * k;           // the notch: where the ground line leaves the house
    const q = [nx, ny, nx + dir * .07 * W, ny + .36 * W, nx + dir * .30 * (R - Math.abs(nx - cx)), ground + .05 * W, cx + dir * R, ground - .03 * W];
    const gableLen = polyLen(gable), wingLen = polyLen(wing);
    dNs.push(dN); ends.push([q[6], q[7]]);
    for (let i = 0; i < H; i++) {
      const d = i / (H - 1), t = d <= dN ? 0 : (d - dN) / (1 - dN), pt = outline.getPointAtLength(wrap(apexLen + dir * d * len));
      const ax = loaderC.x + pt.x * k, ay = loaderC.y + pt.y * k, m = 1 - t;
      const b0 = m * m * m, b1 = 3 * m * m * t, b2 = 3 * m * t * t, b3 = t * t * t;
      const b = t > 0 ? polyAt(wing, wingLen * t) : polyAt(gable, gableLen * d / dN);
      // C: the control point of the path it flies along. As in the old opening (which wrapped this line round the
      // house), it bows out away from the middle of the house, the free ends widest, so the ends swing out first
      // and the roof follows them onto the photo. This is that old wrap run backwards.
      const bx = ox + b[0] * sc, by = oy + b[1] * sc, ux = ax - centre[0], uy = ay - centre[1], ul = Math.hypot(ux, uy) || 1;
      const push = (.3 + .7 * d) * L * .55;
      line.set([ax, ay, (ax + bx) / 2 + ux / ul * push, (ay + by) / 2 + uy / ul * push, bx, by, d, t], (h * H + i) * 8);
    }
  });

  // --- the beans -> short dashes -> every other line of the drawing.
  // Each bean's outline (and its slit, on the bigger beans) is cut into pieces; each piece is a dash. The drawing is
  // cut into as many pieces, and only where it is on screen: on a phone the wings of the house run off both edges.
  const segs = [], ink = new Path2D();
  for (const st of LINEART.inner) {
    ink.moveTo(ox + st[0] * sc, oy + st[1] * sc);
    for (let i = 2; i < st.length; i += 2) {
      ink.lineTo(ox + st[i] * sc, oy + st[i + 1] * sc);
      const c = clipSeg(ox + st[i - 2] * sc, oy + st[i - 1] * sc, ox + st[i] * sc, oy + st[i + 1] * sc, -24, -24, vw + 24, full.h + 24);
      if (c && Math.hypot(c[2] - c[0], c[3] - c[1]) > .5) segs.push(c);
    }
  }
  const paths = [];
  for (const b of [...beans].sort((x, y) => x.cx - y.cx)) {              // left to right, as the drawing's pieces are taken below
    b.tb = .08 + (1 - b.r) * .14 + rnd(b.i, 1) * .02;                     // when this bean breaks up: the roof first, the floor by .24
    const [bodyEl, slitEl] = b.el.querySelectorAll('path');
    paths.push({ b, el: bodyEl, len: bodyEl.getTotalLength(), min: 3 });
    if (b.size >= 44 && slitEl) paths.push({ b, el: slitEl, len: slitEl.getTotalLength(), min: 1 });
  }
  const unit = paths.reduce((a, p) => a + p.len, 0) / (vw < 700 ? 650 : 1100);
  for (const p of paths) p.n = Math.max(p.min, Math.round(p.len / unit));
  const M = paths.reduce((a, p) => a + p.n, 0), to = [];
  allocate(segs.map(c => Math.hypot(c[2] - c[0], c[3] - c[1])), M).forEach((n, i) => {
    const c = segs[i];
    for (let j = 0; j < n; j++) to.push([lerp(c[0], c[2], j / n), lerp(c[1], c[3], j / n), lerp(c[0], c[2], (j + 1) / n), lerp(c[1], c[3], (j + 1) / n)]);
  });
  to.sort((a, b) => (a[0] + a[2] + (a[1] + a[3]) * .15) - (b[0] + b[2] + (b[1] + b[3]) * .15));   // the left of the house feeds the left of the drawing
  const arr = () => new Float32Array(M);
  const D = { n: M, p0x: arr(), p0y: arr(), c1x: arr(), c1y: arr(), c2x: arr(), c2y: arr(), p3x: arr(), p3y: arr(),   // the flight: a cubic curve
              ax: arr(), ay: arr(), bx: arr(), by: arr(),                 // the two ends of the piece of the drawing it becomes
              a0: arr(), a1: arr(), sh: arr(), th: arr(),                 // angle and half-length: as a piece of bean, as a piece of drawing
              t0: arr(), dur: arr(), wob: arr() };
  let n = 0;
  for (const p of paths) {
    const b = p.b, rot = b.rot * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
    const at = l => { const pt = p.el.getPointAtLength(l); return [loaderC.x + (b.cx + pt.x * cs - pt.y * sn) * k, loaderC.y + (b.cy + pt.x * sn + pt.y * cs) * k]; };
    let from = at(0);
    for (let j = 0; j < p.n; j++, n++) {
      const end = at(p.len * (j + 1) / p.n), e = to[n];
      const r1 = rnd(n, 2), r2 = rnd(n, 3), r3 = rnd(n, 4), r4 = rnd(n, 5), r5 = rnd(n, 6);
      const x0 = (from[0] + end[0]) / 2, y0 = (from[1] + end[1]) / 2, x3 = (e[0] + e[2]) / 2, y3 = (e[1] + e[3]) / 2;
      const dx = x0 - centre[0], dy = y0 - centre[1], dl = Math.hypot(dx, dy) || 1, burst = (.12 + .16 * r3) * reach;   // it bursts away from the house, and up
      const tx = x3 - x0, ty = y3 - y0, tl = Math.hypot(tx, ty) || 1, swirl = (.06 + .08 * r4) * reach * (r5 < .5 ? -1 : 1);   // and swirls in sideways
      D.p0x[n] = x0; D.p0y[n] = y0; D.p3x[n] = x3; D.p3y[n] = y3;
      D.c1x[n] = x0 + dx / dl * burst; D.c1y[n] = y0 + dy / dl * burst - burst * .4;
      D.c2x[n] = x3 - ty / tl * swirl; D.c2y[n] = y3 + tx / tl * swirl;
      D.ax[n] = e[0]; D.ay[n] = e[1]; D.bx[n] = e[2]; D.by[n] = e[3];
      D.a0[n] = Math.atan2(end[1] - from[1], end[0] - from[0]); D.sh[n] = Math.hypot(end[0] - from[0], end[1] - from[1]) / 2;
      D.a1[n] = Math.atan2(e[3] - e[1], e[2] - e[0]); D.th[n] = Math.hypot(e[2] - e[0], e[3] - e[1]) / 2;
      D.t0[n] = b.tb + r1 * .03; D.dur[n] = .48 + r2 * .08 - D.t0[n]; D.wob[n] = rnd(n, 7);   // they all land between .48 and .56
      from = end;
    }
  }
  // --- the smoke: puffs that leave the chimney, billow, then tighten into the two curls of the logo
  wisps = wisps || measureWisps();
  puffSprite = puffSprite || makePuffSprite();
  const puffs = [], nPuffs = vw < 700 ? 220 : 340;
  for (let i = 0; i < nPuffs; i++) {
    const r = j => frac(Math.sin((i + 1) * (12.9898 + j * 7.13)) * 43758.5453);
    const wi = r(1) < .62 ? 0 : 1, w = wisps[wi], stray = r(2) < .24;
    let h = r(3);
    for (let tries = 0; tries < 6 && wispAt(w, h).hw / w.hwMax < r(4 + tries); tries++) h = r(10 + tries);   // more puffs where the curl is widest
    puffs.push({
      wi, stray, h: stray ? 1.2 + .9 * r(5) : h,           // strays drift on above the tip and thin out
      off: (r(6) - .5) * 2,                                 // where across the curl's width it settles
      born: r(7) * (.12 + .4 * (stray ? .6 : h)),           // low puffs leave first
      life: .24 + .26 * Math.min(1, h) + (stray ? .18 : 0),
      startX: MOUTH.x + (r(8) - .5) * 90, phase: r(9) * 6.283, size: .7 + .6 * r(11),
    });
  }
  G = { line, H, ink, D, puffs, thin, dN: dNs, ends };
}

// ---------- the loader's steam ----------
const steamFront = tau => smooth(.3, 1, tau);      // how far up the curls the solid steam has formed, as the smoke gathers
function drawSmoke(tau, time) {
  const front = lerp(STEAM_BOTTOM, STEAM_TOP, steamFront(tau));
  for (const q of G.puffs) {
    const l = (tau - q.born) / q.life;
    if (l <= 0 || l >= 1.25) continue;
    const w = wisps[q.wi], lc = clamp(l), h = easeOut(lc) * q.h, at = wispAt(w, h);
    const gather = smooth(.35, 1, lc);                                       // loose plume first, then it tightens into the curl
    const sway = Math.sin(time * 1.1 + q.phase + h * 5) * (14 + 30 * h) * (1 - .8 * gather);
    let x = at.cx + q.off * at.hw * lerp(3.4, .8, gather) + sway, y = at.y + Math.cos(time * .8 + q.phase) * 4 * (1 - gather);
    const leave = smooth(0, .22, lc);                                        // it starts in the chimney mouth
    x = lerp(q.startX, x, leave); y = lerp(MOUTH.y + 6, y, leave);
    const rad = (q.stray ? lerp(20, 78, lc) : lerp(18, 20 + 18 * (1 - Math.abs(q.off)), lc) * lerp(2.1, 1, gather)) * q.size;
    // fades in as it leaves, and melts away once the solid steam has formed up to where it sits
    const a = smooth(0, .1, lc) * (q.stray ? (1 - smooth(.3, 1, lc)) * .11 : lerp(.13, .24, gather) * (1 - smooth(-4, 26, y - front)) * (1 - smooth(1, 1.25, l)));
    if (a <= .004) continue;
    const px = loaderC.x + x * k, py = loaderC.y + y * k, pr = rad * k;
    ctx.globalAlpha = a;
    ctx.drawImage(puffSprite, px - pr, py - pr, pr * 2, pr * 2);
  }
  ctx.globalAlpha = 1;
}
function clearCanvas() { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, vw, vh); }
function steamFrame(tau, time) {
  clearCanvas();
  if (tau < 1) drawSmoke(tau, time);
  const front = steamFront(tau), fy = lerp(STEAM_BOTTOM, STEAM_TOP - 60, front);
  steamFade.setAttribute('y1', fy - 46); steamFade.setAttribute('y2', fy + 4);     // solid below the front, fading out just above it
  steam.style.opacity = front > 0 ? 1 : 0;
}

// ---------- the opening as a function of o ----------
// It is the old opening run backwards: there, the drawing's long line wrapped into the logo's outline and the other
// lines broke into dashes that gathered into beans. Every phase is a pure function of o; the clock itself is linear.
//   0 - .08    the steam drifts up and goes
//   .04 - .28  the stretch: the floor splits and the lower walls unroll into two ground lines, thinning as they go;
//              the name steps down (.04 - .18) to stay under them
//   .08 - .26  the beans break into dashes, roof first; each dash bursts away from its bean and then drifts
//   (no hold: the pull starts while the stretch is still running, so the line moves straight on to the photo)
//   .22 - .32  the chimney slides down and goes
//   .20 - .50  the pull: the ground lines rise into the wings' roofline, the roof narrows into the pavilion's gable,
//              and the whole line thins
//   .48 - .56  the dashes land on the drawing                   .72 - .86   the roofline and the drawing fade
//   .50 - .60  the drawing's lines are inked in over them       .40 - .76   the title glides to its place on the photo
//   .54 - .62  the dashes fade under the ink                    .76 - .92   the header's logo and WhatsApp button
//   .58 - .76  the day photo comes up under the lines                       fade in, and the tagline
const WSTEPS = 12;                                 // how many widths the thinning outline is drawn in
const DROP = .18;                                  // the stretch: how far below the logo's floor the ground lines lie, in logo widths
const mixAngle = (a, b, t) => { let d = b - a; d -= Math.PI * Math.round(d / Math.PI); return a + d * t; };   // lines have no direction
function drawPlay() {
  clearCanvas();
  const { line, H, D, thin } = G, fade = 1 - smooth(.72, .86, o);
  ctx.strokeStyle = GOLD_MARK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // the long line: the logo's own outline until .04 (the SVG draws that), then this
  if (o >= .04 && fade > 0) {
    const U = clamp((o - .04) / .44), thick = 43 * k;
    ctx.globalAlpha = fade;
    if (!G.hx) { G.hx = new Float32Array(2 * H); G.hy = new Float32Array(2 * H); G.hb = new Uint8Array(2 * H); }
    const { hx, hy, hb } = G;
    for (let h = 0; h < 2; h++) {
      let pw = 0;
      for (let i = 0; i < H; i++) {
        const n = h * H + i, j = n * 8, d = line[j + 6], t = line[j + 7];
        // the free ends leave first and the rest follows in one movement, the roof peak last; each point flies
        // along its own curve (A -> C -> B), with no stop on the way, and thins as soon as it has left the logo
        const e = easeInOut(clamp((U - (1 - d) * .5) / .5)), m = 1 - e;
        hx[n] = m * m * line[j] + 2 * m * e * line[j + 2] + e * e * line[j + 4]; hy[n] = m * m * line[j + 1] + 2 * m * e * line[j + 3] + e * e * line[j + 5];
        const w = lerp(thin, thick, Math.pow(1 - e, 5));
        // the piece that ends here: its width as one of WSTEPS steps from thin to thick (0 marks the first point of a half)
        hb[n] = i ? 1 + Math.round(clamp(((w + pw) / 2 - thin) / (thick - thin || 1)) * (WSTEPS - 1)) : 0;
        pw = w;
      }
    }
    // All the pieces of one width are stroked together: a dozen strokes a frame, not 260.
    for (let b = 1; b <= WSTEPS; b++) {
      let any = false;
      for (let n = 1; n < 2 * H; n++) {
        if (hb[n] !== b) continue;
        if (!any) { ctx.beginPath(); any = true; }
        ctx.moveTo(hx[n - 1], hy[n - 1]); ctx.lineTo(hx[n], hy[n]);
      }
      if (any) { ctx.lineWidth = lerp(thin, thick, (b - 1) / (WSTEPS - 1)); ctx.stroke(); }
    }
  }
  // the rest of the drawing, inked in over the dashes that have landed on it
  const inked = smooth(.50, .60, o) * fade;
  if (inked > 0) { ctx.globalAlpha = inked; ctx.lineWidth = thin; ctx.stroke(G.ink); }

  // the dashes: one path for all of them
  const da = 1 - smooth(.54, .62, o);
  if (o > .08 && da > 0) {
    ctx.globalAlpha = da; ctx.lineWidth = thin; ctx.beginPath();
    for (let i = 0; i < D.n; i++) {
      const tt = (o - D.t0[i]) / D.dur[i];
      if (tt <= 0) continue;                                                // still part of its bean
      if (tt >= 1) { ctx.moveTo(D.ax[i], D.ay[i]); ctx.lineTo(D.bx[i], D.by[i]); continue; }   // landed: a piece of the drawing, end to end
      const E = lerp(easeOut(tt), easeInOut(tt), tt), m = 1 - E;     // away from the bean at once, then a long drift, and a soft landing
      const b0 = m * m * m, b1 = 3 * m * m * E, b2 = 3 * m * E * E, b3 = E * E * E;
      const x = b0 * D.p0x[i] + b1 * D.c1x[i] + b2 * D.c2x[i] + b3 * D.p3x[i], y = b0 * D.p0y[i] + b1 * D.c1y[i] + b2 * D.c2y[i] + b3 * D.p3y[i];
      const vx = 3 * m * m * (D.c1x[i] - D.p0x[i]) + 6 * m * E * (D.c2x[i] - D.c1x[i]) + 3 * E * E * (D.p3x[i] - D.c2x[i]);
      const vy = 3 * m * m * (D.c1y[i] - D.p0y[i]) + 6 * m * E * (D.c2y[i] - D.c1y[i]) + 3 * E * E * (D.p3y[i] - D.c2y[i]);
      // it turns from the bean's edge to the way it is drifting (each a little off, so they do not comb), then to its line
      const a = mixAngle(mixAngle(D.a0[i], Math.atan2(vy, vx) + (D.wob[i] - .5) * 1.4, smooth(0, .15, E)), D.a1[i], smooth(.7, 1, E));
      const hl = Math.max(1.2, lerp(D.sh[i], D.th[i], smooth(0, .5, E))), cx = Math.cos(a) * hl, cy = Math.sin(a) * hl;
      ctx.moveTo(x - cx, y - cy); ctx.lineTo(x + cx, y + cy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// The logo's own parts leaving, as o runs.
function logoPlay() {
  logo.style.opacity = o >= .58 ? 0 : 1;
  const st = smooth(0, .08, o);
  steamFade.setAttribute('y1', -100); steamFade.setAttribute('y2', -40);  // the steam whole
  steam.style.opacity = 1 - st; steam.style.transform = `translateY(${-40 * st}px)`;
  const ch = smooth(.22, .32, o);                    // the chimney stays through the stretch
  chimney.style.opacity = 1 - ch; chimney.style.transform = `translateY(${46 * ch}px)`;
  outline.style.opacity = o < .04 ? 1 : 0;
  for (const b of beans) {                           // (a bean is written only when it changes: most frames, none does)
    const c = clamp((o - b.tb) / .025);
    if (c === b.shownC) continue;
    b.shownC = c;
    setBean(b, b.cx, b.cy, lerp(1, .6, c), 1 - c);
  }
}
// The logo as the loader shows it: the outline and the chimney, no steam yet. The beans are js/progress.js's.
function logoLoaderPose() {
  logo.style.opacity = 1; outline.style.opacity = 1; chimney.style.opacity = 1; chimney.style.transform = 'none';
  steam.style.opacity = 0; steam.style.transform = 'none';
}

// Everything on the stage that is not the logo or the canvas, from o and s. Pure: call it whenever either changes.
function paint() {
  const up = smooth(.58, .76, o), out = 1 - smooth(.35, .75, s);
  card.style.opacity = Math.max(.001, up) * out;       // never quite 0: the photo is drawn once, early, not in the middle of the play
  card.style.transform = `scale(${(lerp(1.04, 1, up) * (1 + .06 * s)).toFixed(4)})`;
  card.style.setProperty('--shade', up);

  // the title: from under the logo (pose A, small and gold) to its place on the photo (pose B); it leaves with the photo
  const g = easeInOut(clamp((o - .40) / .36));
  const step = T.drop * easeInOut(clamp((o - .04) / .14));      // it steps down ahead of the ground lines as the outline stretches
  title.style.transform = `translateY(${(lerp(T.dy + step, 0, g) - 40 * s).toFixed(1)}px) scale(${lerp(T.sA, 1, g).toFixed(4)})`;
  title.style.opacity = out;
  h1.style.color = mix(C_GOLD, C_WHITE, up);
  estd.style.color = mix(C_GOLD, C_LIGHT, up);
  // while it is gold on the green stage, a green halo keeps it clear of the gold lines that pass behind it
  title.style.textShadow = up > 0 ? '' : HALO; h1.style.textShadow = up > 0 ? '' : 'inherit';
  estd.style.transform = `scale(${lerp(T.cs, 1, g).toFixed(4)})`;
  tagline.style.opacity = smooth(.76, .92, o);

  // the header: its logo and the WhatsApp button come in at the end of the opening; the bar and the name with the scroll
  header.style.opacity = state === 'hero' ? '' : smooth(.76, .92, o);
  const bar = reduced ? 1 : smooth(.3, .7, s);
  header.style.setProperty('--hdr', bar);
  wordmark.style.opacity = bar;

  // the hints and the day and night button belong to the very top; the welcome lines come up once the title has gone
  stage.style.setProperty('--top', 1 - smooth(0, .15, s));
  stage.classList.toggle('away', s >= .15);
  const wl = reduced ? 0 : smooth(.7, 1, s);
  welcome.style.opacity = wl; welcome.style.transform = `translateY(calc(-50% + ${((1 - wl) * 30).toFixed(1)}px))`;
}
function paintPlay() { drawPlay(); logoPlay(); paint(); }
const readS = () => (span > 0 ? clamp(window.scrollY / span) : 0);

// ---------- loader ----------
const fontLoad = f => (document.fonts && document.fonts.load ? document.fonts.load(f) : Promise.resolve());
const imgReady = img => new Promise(res => {
  if (img.complete && img.naturalWidth) return res();
  img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true });
});
const decoded = img => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());

// The night photo is never in the markup with a src: it is fetched here, once. With the loader it is streamed, so its
// bytes count; without, it loads the plain way. The day and night button is enabled once it has decoded.
let nightAsked = false;
function loadNight(url = night.dataset.src) {
  nightAsked = true;
  let fellBack = false;
  night.addEventListener('error', () => { if (!fellBack) { fellBack = true; night.src = night.dataset.fallback; } });
  night.addEventListener('load', () => decoded(night).then(() => {
    nightReady = true; sky.disabled = false;
    if (params.has('night')) setNight(true, true);
    else if (fixedNv != null && state === 'hero') { nv = fixedNv; paintNight(); }   // ?nv=: the change, frozen there
    if (spot) spot.sync();
    if (state === 'hero') firstHint();
  }), { once: true });
  night.src = url;
}

// Resolves to 'done' when the house is full and the page is ready, or 'abort' if the page turns out not to be at the top.
function runLoader() {
  return new Promise(done => {
    logoLoaderPose();
    const bar = Object.assign(document.createElement('div'), { id: 'load-a11y', className: 'vh' });
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Loading');
    bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', 100); bar.setAttribute('aria-valuenow', 0);
    body.append(bar);
    if (fixedLoad != null) {                      // ?load=: frozen there, beans landed
      shown = fixedLoad; fill.set(shown, 0); fill.set(shown, 1e7);
      bar.setAttribute('aria-valuenow', Math.floor(shown * 10) * 10);
      return;
    }
    // What the beans count (weights add up to 100). After 7.2 s everything counts as done, so the loader has gone by 8 s.
    const prog = createProgress({ timeout: 7200 });
    prog.add(20, Promise.resolve());                                        // the code and styles: here already
    prog.add(7, fontLoad('1em Marcellus'));
    prog.add(8, fontLoad('1em "Maven Pro"'));
    prog.add(40, imgReady(day).then(() => decoded(day)));                   // the day photo
    nightAsked = true;
    prog.stream(15, night.dataset.src).then(loadNight);                     // the night photo
    prog.add(10, new Promise(res => (document.readyState === 'complete' ? res() : addEventListener('load', res, { once: true }))));

    let aborted = false, said = 0;
    const onScroll = () => { if (window.scrollY > 2) aborted = true; };     // the browser restored a scroll position late
    addEventListener('scroll', onScroll, { passive: true });
    const t0 = performance.now(); let last = t0;
    (function tick(now) {
      const dt = Math.min(1, (now - last) / 1000); last = now;
      shown += clamp(prog.raw - shown, 0, .8 * dt);                         // at most 80% a second, so the fill is always seen
      fill.set(shown, now);
      const pct = Math.floor(shown * 10) * 10;
      if (pct !== said) { said = pct; bar.setAttribute('aria-valuenow', pct); }
      const full = prog.complete && shown >= 1 && fill.settled(now) && now - t0 >= 1600 && !holdLoader;
      if (aborted || full) { removeEventListener('scroll', onScroll); bar.remove(); return done(aborted ? 'abort' : 'done'); }
      requestAnimationFrame(tick);
    })(t0);
  });
}
function runSteam() {
  return new Promise(done => {
    setState('steam');
    const t0 = performance.now();
    (function tick(now) {
      const tau = clamp((now - t0) / 1000 / STEAM_S);
      steamFrame(tau, now / 1000);
      if (tau >= 1) return done();
      requestAnimationFrame(tick);
    })(t0);
  });
}
function runPlay() {
  return new Promise(done => {
    body.classList.remove('loading'); body.classList.add('opening');
    setState('play');
    // Nothing is blocked. The first sign of a scroll makes the rest of the play run in 0.6 s.
    let rate = 1, rushed = false;
    const rush = () => { if (!rushed) { rushed = true; rate = Math.max(1, (1 - o) * PLAY_S / RUSH_S); } };
    const onKey = e => { if ([' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) rush(); };
    const onScroll = () => { if (window.scrollY > 2) rush(); };
    addEventListener('wheel', rush, { passive: true }); addEventListener('touchmove', rush, { passive: true });
    addEventListener('keydown', onKey); addEventListener('scroll', onScroll, { passive: true });
    let last = performance.now();
    (function tick(now) {
      const dt = (now - last) / 1000; last = now;
      s = readS();
      o = s >= 1 ? 1 : Math.min(1, o + dt / PLAY_S * rate);                // scrolled clean past the stage: nothing left to show
      if (o < 1) { paintPlay(); return requestAnimationFrame(tick); }
      removeEventListener('wheel', rush); removeEventListener('touchmove', rush);
      removeEventListener('keydown', onKey); removeEventListener('scroll', onScroll);
      done();
    })(last);
  });
}

// ---------- the hero ----------
function enterHero(skipped) {
  o = 1; s = readS();
  logo.style.display = 'none';
  clearCanvas(); canvas.style.display = 'none';
  body.classList.remove('loading', 'opening'); body.classList.add('opened', 'cv-run');
  if (skipped) body.classList.add('cv-skip');
  state = 'hero';
  paint();
  try { sessionStorage.setItem('cv-seen', '1'); } catch (e) { /* private mode */ }
  emit('cv:state', { state }); emit('cv:opened');
  // The coffee bean: on any screen, by itself (or frozen by ?bean=). Nothing is made until the first one is due.
  if (!reduced && params.get('spot') !== '0') {
    spot = createSpotlight({
      day, night, freeze: beanFreeze, seed: beanSeed,
      fit: () => ({ w: full.w, h: full.h, ox: photo.ox, oy: photo.oy, pw: LINEART.w * photo.sc, ph: LINEART.h * photo.sc }),
      allowed: () => state === 'hero' && s < .15 && nightReady && !changing,
      nightUp: () => nightOn,
    });
    spot.sync();
  }
  if (!nightAsked) loadNight();
  if (hintForced) hints.classList.add('show');
  firstHint(); armIdle();
}
// The scroll leg: applied straight from the scroll event, with no smoothing of its own and no frame loop.
addEventListener('scroll', () => {
  if (state !== 'hero') return;
  const v = readS();
  if (v === s) return;
  const top = s < .15;
  s = v; paint();
  if (spot && top !== (s < .15)) spot.sync();        // the coffee bean belongs to the still hero only
}, { passive: true });

// ---------- day and night ----------
// nv runs 0 (day) .. 1 (night), 1.2 s for the whole run: the night photo simply fades in over the day one, and out
// again for night to day. A switch in the middle of either turns back from where it is.
// With reduced motion (and for ?night=1) nv only ever is 0 or 1, and the stylesheet cross-fades the photo.
let nightRaf = 0, nightLast = 0;
function paintNight() {
  // a plain, even cross-fade from one photo to the other, the same both ways
  night.style.opacity = nv <= 0 ? 0 : nv >= 1 ? 1 : easeInOut(nv).toFixed(4);
}
function nightTick(now) {
  const dt = (now - nightLast) / 1000; nightLast = now;
  nv = clamp(nv + (nightOn ? 1 : -1) * dt / 1.2);
  paintNight();
  if (nv > 0 && nv < 1) { nightRaf = requestAnimationFrame(nightTick); return; }
  nightRaf = 0; changing = false;
  if (spot) spot.sync();                           // the coffee bean may come back, showing the other photo now
}
function setNight(to, instant = false) {
  if (!nightReady || to === nightOn) return;
  changing = true; nightOn = to;
  if (spot) spot.sync();                           // a coffee bean on screen fades away as the change starts
  stage.classList.toggle('is-night', to); sky.setAttribute('aria-pressed', to);
  emit('cv:night', { night: to });
  hideHint();
  if (reduced || instant) {                       // reduced motion: the stylesheet cross-fades it in 200 ms
    if (instant) night.style.transition = 'none';
    nv = to ? 1 : 0; paintNight();
    if (instant) { void night.offsetWidth; night.style.transition = ''; }
    changing = false;
    if (spot) spot.sync();
    return;
  }
  if (!nightRaf) { nightLast = performance.now(); nightRaf = requestAnimationFrame(nightTick); }
}
const canSwitch = () => state === 'hero' && s < .15 && nightReady;

// A click (mouse), a tap (touch and pen), or the button (keyboard, and anyone).
// Where: the photo and the title under it, with a little room below. That is the stage from its top edge down to
// TAP_PAD px under the tagline (or under the photo, if that ends lower), measured when the press ends. In landscape
// the photo fills the stage, so it is the whole stage; in portrait it stops under the title, clear of what lies below.
// A tap: down and up within TAP_MS, without moving more than TAP_MOVE px, not on a link or a button. A swipe is not
// a tap: the browser takes the pointer away as it starts to scroll (pointercancel). Nothing here stops a scroll.
const TAP_PAD = 40, TAP_MS = 500, TAP_MOVE = 10;
let lastPointer = 'mouse', tap = null;
const onControl = e => e.target instanceof Element && e.target.closest('a, button');
function inZone(e) {
  const r = stage.getBoundingClientRect();
  const bottom = Math.min(r.bottom, Math.max(card.getBoundingClientRect().bottom, title.getBoundingClientRect().bottom) + TAP_PAD);
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= bottom;
}
// which hint shows ("click" or "tap") follows the pointer last used
const byTouch = on => stage.classList.toggle('by-touch', on);
byTouch(params.has('touch') || !matchMedia('(hover: hover) and (pointer: fine)').matches);
stage.addEventListener('pointerdown', e => {
  lastPointer = e.pointerType || 'mouse';
  byTouch(lastPointer !== 'mouse');
  tap = lastPointer === 'mouse' || !e.isPrimary || !canSwitch() || onControl(e) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
}, { passive: true });
stage.addEventListener('pointermove', e => {
  if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP_MOVE) tap = null;
}, { passive: true });
for (const type of ['pointercancel', 'pointerleave']) stage.addEventListener(type, () => { tap = null; }, { passive: true });
addEventListener('scroll', () => { tap = null; }, { passive: true });
stage.addEventListener('pointerup', e => {
  const t = tap; tap = null;
  if (!t || e.pointerId !== t.id || e.timeStamp - t.t >= TAP_MS || Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_MOVE) return;
  if (onControl(e) || !canSwitch() || !inZone(e)) return;
  setNight(!nightOn);
}, { passive: true });
stage.addEventListener('click', e => {
  if (onControl(e) || !canSwitch() || !inZone(e)) return;
  if ((e.pointerType || lastPointer) === 'mouse') setNight(!nightOn);       // a finger's tap has been dealt with above
});
sky.addEventListener('click', () => { if (canSwitch()) setNight(!nightOn); });

// The hint beside the button: shown shortly after the hero first stands, then again whenever the page has rested at
// the top, untouched, for 12 s. Any scroll, click, key or touch hides it at once (moving the mouse does not count).
let hintHide = 0, idle = 0, hinted = false;
function showHint(ms) {
  if (!canSwitch() || window.scrollY > 4 || document.hidden) return;
  hints.classList.add('show');
  if (!reduced) { sky.classList.remove('pulse'); void sky.offsetWidth; sky.classList.add('pulse'); }   // two pulses
  clearTimeout(hintHide); hintHide = setTimeout(hideHint, ms);
}
function hideHint() {
  clearTimeout(hintHide); sky.classList.remove('pulse');
  if (!hintForced) hints.classList.remove('show');
}
function firstHint() {                             // once: when the hero stands and the night photo is ready
  if (hinted || !nightReady || state !== 'hero') return;
  hinted = true;
  setTimeout(() => showHint(8000), 900);
}
function armIdle() {
  clearTimeout(idle);
  idle = setTimeout(() => { showHint(6000); armIdle(); }, 12000);
}
for (const type of ['scroll', 'wheel', 'pointerdown', 'touchstart', 'keydown']) {
  addEventListener(type, () => { if (state === 'hero') { hideHint(); armIdle(); } }, { passive: true });
}

// ---------- start ----------
function repaint() {
  layout();
  if (state === 'hero') { s = readS(); paint(); paintNight(); }
  else if (state === 'play') paintPlay();
  else { paint(); if (fixedLoad != null) { fill.set(shown, 0); fill.set(shown, 1e7); } }
}
async function start() {
  let seen = false;
  try { seen = !!sessionStorage.getItem('cv-seen'); } catch (e) { /* storage blocked: show the loader */ }
  const asked = fixedLoad != null || holdLoader;                                      // a loader flag wins over "already seen"
  const skip = reduced || params.has('noloader') || params.has('night') || fixedNv != null || beanFreeze != null || fixedOpen === 1
    || (!asked && fixedOpen == null && (seen || location.hash.length > 1 || window.scrollY > 2));
  if (skip) state = 'hero';                        // (so the layout skips the opening's geometry)
  layout();
  addEventListener('resize', repaint);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(repaint);    // the title is measured again in its own font
  if (skip) {
    enterHero(true);
    // A link to a section, opened before the page could scroll (it cannot while it is loading): go there now.
    const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (to) setTimeout(() => { if (window.scrollY <= 2) to.scrollIntoView(); }, 0);
    return;
  }
  if (fixedOpen != null) {                         // ?open=: that moment of the opening, still
    body.classList.remove('loading'); body.classList.add('opening', 'cv-run');
    state = 'play'; o = fixedOpen;
    fill.fullPose(); paintPlay();
    return loadNight();
  }
  paint();                                         // the title goes under the logo before it is first shown
  body.classList.add('cv-run');
  setState('loading');
  if (await runLoader() === 'abort') return enterHero(true);
  await runSteam();
  await runPlay();
  enterHero(false);
}
start();
