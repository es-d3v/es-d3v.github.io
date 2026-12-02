// Caffeine Villas — loader and opening scroll sequence.
// Everything in the opening is a function of one progress value p (0..1), so any moment can be frozen:
//   ?p=0.55        freeze the sequence at that progress (no loader)
//   ?loader=hold   keep the loader looping
//   ?noloader=1    skip the loader
//   ?rm=1          force the reduced-motion path
//   ?reveal=0.5    hold the photo coming out of the house at that progress (0..1), straight after the loader
import { LOGO_SVG } from './logo-data.js';
import { LINEART } from './lineart-data.js';
import { addLock } from './lock.js';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bez = (a, c, b, t) => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

const VB = { w: 1300, h: 1250 };          // logo viewBox
const MOUTH = { x: 370, y: 388 };         // chimney mouth, viewBox units
const THROAT = { x: 372, y: 640 };        // where the chimney opens into the house
const BODY = { x: 658.5, y: 986, w: 745, h: 360 };   // solid wall block of the house silhouette (for the reveal mask)
const PHOTO_AR = 1264 / 688;

const params = new URLSearchParams(location.search);
const fixedP = params.has('p') ? clamp(parseFloat(params.get('p'))) : null;
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const body = document.body, opening = $('#opening'), stage = $('#stage'), card = $('#card');
const night = $('#ph-night'), title = $('#title'), welcome = $('#welcome'), hint = $('#hint');
const header = $('#header'), wordmark = $('#wordmark'), slot = $('#logo-slot');
const logo = $('#logo');

logo.innerHTML = LOGO_SVG;
slot.innerHTML = LOGO_SVG.replace(/ (clip-path|mask)="[^"]*"/g, '').replace(/id="/g, 'data-id="');   // static copy for the header: no ids, no clips
slot.style.opacity = 0;
const svg = logo.querySelector('svg');
const outline = $('#house-outline', svg), chimney = $('#chimney', svg), steam = $('#steam', svg), liquid = $('#liquid', svg);
const steamFade = $('#steam-fade', svg);
const beans = [...svg.querySelectorAll('.bean')].map(el => ({ el, cx: +el.dataset.cx, cy: +el.dataset.cy, rot: +el.dataset.rot, i: +el.dataset.i }));
[...beans].sort((a, b) => b.cy - a.cy).forEach((b, k, arr) => { b.r = k / (arr.length - 1); });   // r = 0 at the floor, 1 at the roof

function setBean(b, x, y, s, o) {
  b.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${b.rot}) scale(${s.toFixed(3)})`);
  b.el.style.opacity = o;
}
// A bean travelling from the chimney mouth, down the chimney, to its place. u: 0 at the mouth, 1 at rest.
function beanIn(b, u) {
  if (u <= 0) return setBean(b, MOUTH.x, MOUTH.y, .3, 0);
  const t = easeOut(clamp(u));
  const pt = bez(MOUTH, THROAT, { x: b.cx, y: b.cy }, t);
  setBean(b, pt.x, pt.y, lerp(.35, 1, t), clamp(u * 5));
}

// ---------- layout ----------
let vw, vh, portrait, full, L, Lh, logoC, loaderC, dock;
function layout() {
  vw = stage.clientWidth; vh = stage.clientHeight; portrait = vh > vw * 1.05;
  if (portrait) {
    full = { x: 0, y: 0, w: vw, h: Math.round(vh * .5) };
    L = Math.min(vw * .62, vh * .38);
  } else {
    full = { x: 0, y: 0, w: vw, h: vh };
    L = Math.min(vh * .46, vw * .4);
  }
  Lh = L * VB.h / VB.w;
  logoC = { x: (vw - L) / 2, y: (portrait ? vh * .7 : vh * .73) - Lh / 2 };
  loaderC = { x: (vw - L) / 2, y: (vh - Lh) / 2 };
  const r = slot.getBoundingClientRect();
  dock = { x: r.left, y: r.top, s: r.width / L };
  logo.style.width = L + 'px';
  layoutLines();
}

// ---------- the opening sequence as a function of p ----------
// The photo becomes a line drawing, and the lines flow into the logo.
// 1. The house is drawn in gold over the night photo; the photo fades.
// 2. One long line (the roof edge) lifts off and drapes itself into the outline of the logo's house,
//    middle first, the two halves wrapping round until they meet at the floor. The real outline is inked in
//    behind it as each part lands.
// 3. Meanwhile every other line breaks into pieces that drift, swirl round the house and gather into beans.
//    The moment a bean's pieces arrive, the real bean replaces them.
// 4. When the house is full, the steam rises. Then the logo docks into the header.
const canvas = $('#lines'), ctx = canvas.getContext('2d');
const GOLD_MARK = getComputedStyle(document.documentElement).getPropertyValue('--gold-mark').trim() || '#b0862a';
const frac = x => x - Math.floor(x);
// scroll progress at which each stage runs; `hold` is the pause on the finished logo before it docks
const TB = { draw: [.16, .30], fade: [.24, .36], string: [.38, .64], beans: .42, steam: [.77, .875], hold: [.875, .94], dock: .945 };
const lockup = $('#lockup');
const BEAN_DUR = .13;
const STEAM_TOP = 92, STEAM_BOTTOM = 396;      // vertical span of the steam in the logo, viewBox units
let DPR = 1, B = null, apexLen = null, wisps = null, puffSprite = null;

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
// Position on a curl at height s (0 = foot, 1 = tip; beyond 1 it carries on upward).
function wispAt(w, s) {
  const f = clamp(s) * (w.rows.length - 1), i = Math.min(w.rows.length - 2, Math.floor(f)), t = f - i, a = w.rows[i], b = w.rows[i + 1];
  const over = Math.max(0, s - 1) * (w.rows[0].y - b.y);
  return { y: lerp(a.y, b.y, t) - over, cx: lerp(a.cx, b.cx, t), hw: lerp(a.hw, b.hw, t) };
}
function makePuffSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, GOLD_MARK); grad.addColorStop(.45, GOLD_MARK + 'b0'); grad.addColorStop(1, GOLD_MARK + '00');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return c;
}

// Integer counts in proportion to `lengths` that add up to exactly `total`.
function allocate(lengths, total) {
  const sum = lengths.reduce((a, b) => a + b, 0);
  const raw = lengths.map(l => l / sum * total), n = raw.map(Math.floor);
  const left = total - n.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - n[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => n[i]++);
  return n;
}
function polyLen(s) { let l = 0; for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return l; }
function polyAt(s, d) {
  for (let i = 2; i < s.length; i += 2) {
    const seg = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
    if (d <= seg || i === s.length - 2) { const t = seg ? clamp(d / seg) : 0; return [lerp(s[i - 2], s[i], t), lerp(s[i - 1], s[i + 1], t)]; }
    d -= seg;
  }
  return [s[0], s[1]];
}
const mixAngle = (a, b, t) => { let d = b - a; d -= Math.PI * Math.round(d / Math.PI); return a + d * t; };   // lines have no direction

function layoutLines() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(vw * DPR); canvas.height = Math.round(vh * DPR);
  const k = L / VB.w, reach = Math.min(vw, vh);
  const centre = [loaderC.x + 658.5 * k, loaderC.y + 780 * k];          // middle of the house
  // The drawing sits exactly where the photo shows the house (object-fit: cover, object-position 50% 62%).
  const sc = Math.max(full.w / LINEART.w, full.h / LINEART.h);
  const ox = full.x + (full.w - LINEART.w * sc) * .5, oy = full.y + (full.h - LINEART.h * sc) * .62;

  // --- the long line -> the outline of the house
  const K = 260, rib = LINEART.ribbon, ribLen = polyLen(rib), total = outline.getTotalLength();
  if (apexLen == null) {                                                  // where along the outline the roof peak is
    let top = 1e9;
    for (let i = 0; i <= 800; i++) { const l = total * i / 800, pt = outline.getPointAtLength(l); if (pt.y < top) { top = pt.y; apexLen = l; } }
  }
  const string = [];
  for (let i = 0; i < K; i++) {
    const q = i / (K - 1), a = polyAt(rib, ribLen * q), s = [ox + a[0] * sc, oy + a[1] * sc];
    const pt = outline.getPointAtLength(((apexLen + (q - .5) * total) % total + total) % total);
    const t = [loaderC.x + pt.x * k, loaderC.y + pt.y * k];
    const d = Math.abs(q - .5) * 2;                                       // 0 at the middle, 1 at the two ends
    let dx = t[0] - centre[0], dy = t[1] - centre[1]; const dl = Math.hypot(dx, dy) || 1;
    const push = (.3 + .7 * d) * L * .55;                                 // the ends swing widest before wrapping in
    string.push({ s, t, c: [(s[0] + t[0]) / 2 + dx / dl * push, (s[1] + t[1]) / 2 + dy / dl * push], d });
  }

  // --- every other line -> beans. Each bean gets its own pieces.
  const pieces = [];
  for (const b of [...beans].sort((x, y) => x.cx - y.cx)) {
    const c = Math.cos(b.rot * Math.PI / 180), s = Math.sin(b.rot * Math.PI / 180), [bodyEl, slitEl] = b.el.querySelectorAll('path');
    const at = el => d => { const p = el.getPointAtLength(d); return [loaderC.x + (b.cx + p.x * c - p.y * s) * k, loaderC.y + (b.cy + p.x * s + p.y * c) * k]; };
    pieces.push({ b, len: bodyEl.getTotalLength(), at: at(bodyEl), min: 3 });
    if (+b.el.dataset.size >= 44) pieces.push({ b, len: slitEl.getTotalLength(), at: at(slitEl), min: 1 });
  }
  const unit = pieces.reduce((a, pc) => a + pc.len, 0) / (vw < 700 ? 700 : 1100), tgt = [];
  for (const pc of pieces) {
    const n = Math.max(pc.min, Math.round(pc.len / unit));
    for (let j = 0; j < n; j++) tgt.push({ a: pc.at(pc.len * j / n), b: pc.at(pc.len * (j + 1) / n), bean: pc.b });
  }
  const M = tgt.length, sLen = LINEART.strokes.map(polyLen), sN = allocate(sLen, M), src = [];
  LINEART.strokes.forEach((st, i) => {
    for (let j = 0; j < sN[i]; j++) {
      const a = polyAt(st, sLen[i] * j / sN[i]), b = polyAt(st, sLen[i] * (j + 1) / sN[i]);
      src.push([ox + a[0] * sc, oy + a[1] * sc, ox + b[0] * sc, oy + b[1] * sc]);
    }
  });
  // Pair pieces left to right, so the left of the drawing feeds the left of the house.
  const so = src.map((d, i) => [(d[0] + d[2]) / 2 + (d[1] + d[3]) * .15, i]).sort((a, b) => a[0] - b[0]).map(e => e[1]);
  for (const b of beans) {
    const r = frac(Math.sin(b.i * 91.7) * 9973.1);
    b.t0 = TB.beans + .04 + b.r * .14 + r * .02;                          // beans form from the floor up
    b.done = b.t0 + .02 + BEAN_DUR;                                       // the moment the real bean takes over
  }
  const dashes = so.map((si, n) => {
    const s = src[si], t = tgt[n];
    const r1 = frac(Math.sin(si * 12.9898) * 43758.5453), r2 = frac(Math.sin(si * 78.233) * 12543.123), r3 = frac(Math.sin(si * 39.425) * 24634.633);
    const p0 = [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], p3 = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
    const up = -Math.PI / 2 + (r1 - .5) * 2.4, lift = (.08 + .16 * r2) * reach;                 // first it lifts off and drifts
    const phi = Math.atan2(p3[1] - centre[1], p3[0] - centre[0]) + 1 + .7 * r3, orbit = (.55 + .4 * r1) * L;   // then it swings round the house
    return {
      order: .12 + .88 * si / M, bean: t.bean, dd: r2 * .02,
      p0, c1: [p0[0] + Math.cos(up) * lift, p0[1] + Math.sin(up) * lift], c2: [centre[0] + Math.cos(phi) * orbit, centre[1] + Math.sin(phi) * orbit], p3,
      a0: Math.atan2(s[3] - s[1], s[2] - s[0]), a1: Math.atan2(t.b[1] - t.a[1], t.b[0] - t.a[0]),
      sh: Math.hypot(s[2] - s[0], s[3] - s[1]) / 2, th: Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) / 2, s,
    };
  });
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
  lockup.style.top = (loaderC.y + Lh * .99) + 'px';                         // the name sits just under the finished logo
  B = { string, dashes, puffs, k, inkPx: 43 * k, e0: apexLen / total };
}

// How far up the curls the solid steam has formed (0 = nothing, 1 = to the tips), as the smoke gathers.
const steamFront = tau => smooth(.3, 1, tau);

function drawSmoke(tau, time) {
  const front = lerp(STEAM_BOTTOM, STEAM_TOP, steamFront(tau)), k = B.k;
  for (const q of B.puffs) {
    const l = (tau - q.born) / q.life;
    if (l <= 0 || l >= 1.25) continue;
    const w = wisps[q.wi], lc = clamp(l), s = easeOut(lc) * q.h, at = wispAt(w, s);
    const gather = smooth(.35, 1, lc);                                       // loose plume first, then it tightens into the curl
    const sway = Math.sin(time * 1.1 + q.phase + s * 5) * (14 + 30 * s) * (1 - .8 * gather);
    let x = at.cx + q.off * at.hw * lerp(3.4, .8, gather) + sway, y = at.y + Math.cos(time * .8 + q.phase) * 4 * (1 - gather);
    const leave = smooth(0, .22, lc);                                        // it starts in the chimney mouth
    x = lerp(q.startX, x, leave); y = lerp(MOUTH.y + 6, y, leave);
    const rad = (q.stray ? lerp(20, 78, lc) : lerp(18, 20 + 18 * (1 - Math.abs(q.off)), lc) * lerp(2.1, 1, gather)) * q.size;
    // fades in as it leaves, and melts away once the solid steam has formed up to where it sits
    let a = smooth(0, .1, lc) * (q.stray ? (1 - smooth(.3, 1, lc)) * .11 : lerp(.13, .24, gather) * (1 - smooth(-4, 26, y - front)) * (1 - smooth(1, 1.25, l)));
    if (a <= .004) continue;
    const px = loaderC.x + x * k, py = loaderC.y + y * k, pr = rad * k;
    ctx.globalAlpha = a;
    ctx.drawImage(puffSprite, px - pr, py - pr, pr * 2, pr * 2);
  }
  ctx.globalAlpha = 1;
}

function drawB(p) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  const tau = (p - TB.steam[0]) / (TB.steam[1] - TB.steam[0]);
  if (tau > 0 && tau < 1.02) drawSmoke(clamp(tau), performance.now() / 1000);
  const r = smooth(TB.draw[0], TB.draw[1], p);
  if (r <= 0 || p > TB.steam[0] + .02) return;
  const thin = vw < 700 ? 1.2 : 1.5;
  ctx.strokeStyle = GOLD_MARK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // the pieces that become beans
  ctx.lineWidth = thin; ctx.beginPath();
  for (const d of B.dashes) {
    if (d.order > r || p >= d.bean.done) continue;
    const E = p <= TB.beans ? 0 : .2 * smooth(TB.beans, d.bean.t0, p) + .8 * easeInOut(clamp((p - d.bean.t0 - d.dd) / BEAN_DUR));
    if (E <= 0) { ctx.moveTo(d.s[0], d.s[1]); ctx.lineTo(d.s[2], d.s[3]); continue; }
    const m = 1 - E, b0 = m * m * m, b1 = 3 * m * m * E, b2 = 3 * m * E * E, b3 = E * E * E;
    const x = b0 * d.p0[0] + b1 * d.c1[0] + b2 * d.c2[0] + b3 * d.p3[0], y = b0 * d.p0[1] + b1 * d.c1[1] + b2 * d.c2[1] + b3 * d.p3[1];
    const vx = 3 * m * m * (d.c1[0] - d.p0[0]) + 6 * m * E * (d.c2[0] - d.c1[0]) + 3 * E * E * (d.p3[0] - d.c2[0]);
    const vy = 3 * m * m * (d.c1[1] - d.p0[1]) + 6 * m * E * (d.c2[1] - d.c1[1]) + 3 * E * E * (d.p3[1] - d.c2[1]);
    // each piece points the way it is flowing, and is shortest mid-flight (the line breaking up)
    let a = mixAngle(d.a0, Math.atan2(vy, vx), smooth(0, .15, E)); a = mixAngle(a, d.a1, smooth(.75, 1, E));
    const h = Math.max(.6, lerp(d.sh, d.th, E) * (1 - .45 * Math.sin(Math.PI * E)));
    const cx = Math.cos(a) * h, cy = Math.sin(a) * h;
    ctx.moveTo(x - cx, y - cy); ctx.lineTo(x + cx, y + cy);
  }
  ctx.stroke();

  // the long line
  const U = clamp((p - TB.string[0]) / (TB.string[1] - TB.string[0])), S = B.string, K = S.length;
  if (U <= 0) {                                                           // still part of the drawing
    const upto = Math.floor(clamp(r / .3) * (K - 1));
    ctx.lineWidth = thin; ctx.beginPath(); ctx.moveTo(S[0].s[0], S[0].s[1]);
    for (let i = 1; i <= upto; i++) ctx.lineTo(S[i].s[0], S[i].s[1]);
    ctx.stroke();
    return;
  }
  let px = 0, py = 0, pe = 0;
  for (let i = 0; i < K; i++) {
    const q = S[i], e = easeInOut(clamp((U - q.d * .5) / .5)), m = 1 - e;
    const x = m * m * q.s[0] + 2 * m * e * q.c[0] + e * e * q.t[0], y = m * m * q.s[1] + 2 * m * e * q.c[1] + e * e * q.t[1];
    if (i && (e < 1 || pe < 1)) {                                         // landed parts are the real outline now
      ctx.lineWidth = lerp(thin, B.inkPx, Math.pow(Math.min(e, pe), 5));  // it thickens into the outline as it lands
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    }
    px = x; py = y; pe = e;
  }
}

// photo: day -> night, then it fades away under the drawing; the title and the scroll hint leave first
function renderPhoto(p) {
  night.style.opacity = smooth(.02, .18, p);
  const gone = smooth(TB.fade[0], TB.fade[1], p);
  card.style.left = full.x + 'px'; card.style.top = full.y + 'px'; card.style.width = full.w + 'px'; card.style.height = full.h + 'px';
  card.style.borderRadius = '0'; card.style.clipPath = 'none';
  card.style.opacity = 1 - gone; card.style.visibility = gone >= 1 ? 'hidden' : 'visible';
  card.style.setProperty('--shade', 1 - smooth(.16, .26, p));

  const tOut = smooth(.03, .12, p);
  title.style.opacity = 1 - tOut; title.style.transform = `translateY(${-tOut * 30}px)`;
  // the scroll hint shows under the finished logo, when the page can be scrolled, and goes as soon as it is
  hint.style.opacity = smooth(LOGO_P - .03, LOGO_P - .004, p) * (1 - smooth(LOGO_P + .004, LOGO_P + .024, p));
}

function render(p) {
  renderPhoto(p);
  drawB(p);

  // the real logo, part by part: outline inked from the roof peak outwards, chimney as the line passes it
  const d = smooth(TB.dock, 1, p), docked = p >= .999;
  const lx = lerp(loaderC.x, dock.x, d), ly = lerp(loaderC.y, dock.y, d), ls = lerp(1, dock.s, d);
  logo.style.transform = `translate(${lx}px, ${ly}px) scale(${ls})`;
  logo.style.opacity = docked || p < TB.string[0] ? 0 : 1;
  slot.style.opacity = docked ? 1 : 0;
  const U = clamp((p - TB.string[0]) / (TB.string[1] - TB.string[0])), w = clamp(2 * U - 1) / 2;   // half of the outline that has landed, each side
  outline.style.opacity = w > 0 ? 1 : 0;
  outline.style.strokeDasharray = `${2 * w} ${1 - 2 * w + .0001}`;
  outline.style.strokeDashoffset = -(B.e0 - w);
  const ch = smooth(.07, .15, w);
  chimney.style.opacity = ch; chimney.style.transform = `translateY(${(1 - ch) * 46}px)`;
  liquid.setAttribute('height', 0);

  // each bean appears the moment its pieces have gathered
  for (const b of beans) {
    if (p >= b.done) setBean(b, b.cx, b.cy, lerp(.8, 1, easeOut(clamp((p - b.done) / .025))), 1);
    else setBean(b, b.cx, b.cy, .8, 0);
  }

  // the steam comes last: smoke leaves the chimney (drawn on the canvas) and the logo's curls form out of it, foot first
  const front = steamFront(clamp((p - TB.steam[0]) / (TB.steam[1] - TB.steam[0])));
  const fy = lerp(STEAM_BOTTOM, STEAM_TOP, front);
  steamFade.setAttribute('y1', fy - 46); steamFade.setAttribute('y2', fy + 4);     // solid below the front, fading out just above it
  steam.style.transform = 'none';
  steam.style.opacity = front > 0 ? 1 : 0;

  // the pause: the finished logo rests with its name and tagline before anything else moves
  const lkIn = smooth(TB.hold[0], TB.hold[0] + .022, p), lkOut = smooth(TB.hold[1] - .014, TB.hold[1] + .006, p);
  lockup.style.opacity = lkIn * (1 - lkOut);
  lockup.style.transform = `translate(-50%, ${(1 - lkIn) * 16 - lkOut * 12}px)`;

  header.style.setProperty('--hdr', smooth(.955, 1, p));
  wordmark.style.opacity = smooth(.975, 1, p);
  const wl = smooth(.955, 1, p);
  welcome.style.opacity = wl; welcome.style.transform = `translateY(calc(-50% + ${(1 - wl) * 30}px))`;
}

// ---------- loader ----------
const CYCLE = 3.6, FILL_DONE = 1.6;
function loaderFrame(c) {           // c: seconds within the cycle
  for (const b of beans) {
    const eu = clamp((c - (1.9 + (1 - b.r) * .95)) / .6);        // evaporation, top beans first
    if (eu > 0) {
      if (eu < .5) {
        const v = easeInOut(eu / .5), pt = bez({ x: b.cx, y: b.cy }, THROAT, MOUTH, v);
        setBean(b, pt.x, pt.y, lerp(1, .5, v), 1);
      } else {
        const v = (eu - .5) / .5;
        setBean(b, MOUTH.x - 10 * v + Math.sin(v * 4.5 + b.i) * 26 * v, MOUTH.y - v * 260, lerp(.5, .1, v), 1 - v);
      }
    } else beanIn(b, (c - b.r * 1.1) / .42);                     // filling, floor beans first
  }
  steam.style.opacity = .2 + .8 * smooth(1.9, 2.3, c) * (1 - smooth(3.2, 3.55, c));
}
function loaderPose() {
  logo.style.transform = `translate(${loaderC.x}px, ${loaderC.y}px) scale(1)`;
  logo.style.opacity = 1; outline.style.strokeDashoffset = 0; chimney.style.opacity = 1;
  steam.style.transform = 'none'; liquid.setAttribute('height', 0);
}

function runLoader(ready) {
  return new Promise(done => {
    const t0 = performance.now(); let isReady = false, prevC = 0;
    ready.then(() => { isReady = true; });
    loaderPose();
    (function tick(now) {
      const t = (now - t0) / 1000, c = t % CYCLE;
      // Leave at the moment the house is full, once the page is ready. The crossing test also catches
      // slow frames that jump over the short "full" window.
      const full = (c >= FILL_DONE && c <= 1.9) || (prevC < FILL_DONE && c >= FILL_DONE);
      if (isReady && params.get('loader') !== 'hold' && t >= FILL_DONE && full) { loaderFrame(FILL_DONE); return done(); }
      prevC = c;
      loaderFrame(c);
      requestAnimationFrame(tick);
    })(t0);
  });
}

// The house opens like a window: the photo is masked by the house silhouette, which grows from the loader logo's house
// until it covers the photo. The photo and its title are first put exactly as the opening's first frame shows them
// (render(0)), so the reveal only moves the mask and fades the logo out and the title in; nothing jumps when it ends.
function revealFrame() {
  renderPhoto(0);
  // The mask is in the card's own coordinates; the logo is fixed to the viewport.
  const r = card.getBoundingClientRect();
  const S0 = L, S1 = Math.max(r.width * VB.w / BODY.w, r.height * VB.w / BODY.h) * 1.1, q = S1 / S0;
  const c0 = { x: loaderC.x - r.left + S0 * BODY.x / VB.w, y: loaderC.y - r.top + S0 * BODY.y / VB.w };   // house body, over the logo
  const c1 = { x: r.width / 2, y: r.height / 2 };                                                         // house body, over the photo
  // One zoom about a fixed point, so the house grows steadily into place instead of sliding first and growing after.
  const F = { x: (c1.x - q * c0.x) / (1 - q), y: (c1.y - q * c0.y) / (1 - q) };
  card.style.webkitMaskImage = card.style.maskImage = 'url(assets/logo/house-mask.svg)';
  return u => {
    const S = S0 * Math.pow(q, easeInOut(u)), z = S / S0;
    const cx = F.x + (c0.x - F.x) * z, cy = F.y + (c0.y - F.y) * z;
    card.style.webkitMaskSize = card.style.maskSize = `${S}px ${S * VB.h / VB.w}px`;
    card.style.webkitMaskPosition = card.style.maskPosition = `${cx - S * BODY.x / VB.w}px ${cy - S * BODY.y / VB.w}px`;
    logo.style.opacity = 1 - smooth(0, .45, u);
    title.style.opacity = smooth(.55, 1, u);
  };
}
function reveal(hold = null) {         // hold: stop at that progress and stay there (?reveal=)
  return new Promise(done => {
    const frame = revealFrame();
    frame(hold ?? 0);                  // under the green cover still, then the cover goes
    body.classList.remove('loading'); body.classList.add('revealing');
    if (hold != null) return;
    const t0 = performance.now(), dur = 1300;
    (function tick(now) {
      const u = clamp((now - t0) / dur);
      frame(u);
      if (u < 1) return requestAnimationFrame(tick);
      card.style.webkitMaskImage = card.style.maskImage = 'none';
      body.classList.remove('revealing');
      done();
    })(t0);
  });
}

// ---------- playing the sequence ----------
// The sequence is not scrubbed by the scroll. It plays by the clock, in one go, and ends on the finished logo with the
// name under it (p = LOGO_P). It starts by itself: a short beat on the photo once the page has opened, then it runs.
// Only the last leg, the logo travelling to the header, follows the scroll. The page is held at the top while it plays
// for the first time (js/lock.js). Coming back to the very top later runs it back to the photo and plays it again if
// the page is left alone there; that replay does not hold the page, and any scroll finishes it almost at once.
const LOGO_P = .908;      // progress at which the logo stands finished
const START_S = 1.0;      // seconds on the photo before the play starts by itself
const PLAY_S = 7.5;       // seconds for the opening to play, photo to finished logo
const REWIND_S = 1.2;     // seconds to run back to the photo when the page returns to the very top
const RUSH_S = 1.1;       // seconds to finish if the page is scrolled on before the play has ended
const FAST_S = .35;       // seconds to finish a replay as soon as the page is scrolled
const GO_P = .94;         // where the first pixel of scroll puts the sequence: the name under the logo is already going and the
                          // logo is about to leave for the header, so the first scroll is felt at once (no stretch of nothing)
let pCur = 0;
const spanOf = () => opening.offsetHeight - window.innerHeight;
const logoY = () => opening.offsetTop;
// where the scroll alone would put the sequence: the finished logo at the very top, then the trip to the header
function targetP() {
  const span = spanOf(), y = window.scrollY - opening.offsetTop;
  if (span <= 0) return 0;
  return y <= 0 ? LOGO_P : GO_P + (1 - GO_P) * clamp(y / (span * .97));
}
let pDrawn = -1, lastT = 0, wait = 0, away = false, rewinding = false;
let first = true;         // the opening has not yet reached the finished logo on this visit
function loop(now) {
  const t = fixedP ?? targetP();
  const dt = Math.min(.25, (now - lastT) / 1000 || 0); lastT = now;
  const y = window.scrollY - opening.offsetTop, atTop = y <= 2;
  if (pCur >= LOGO_P - 1e-6) first = false;
  if (pCur >= .999) away = true;                                    // the logo has reached the header: the page has moved on
  if (atTop && away) { away = false; rewinding = true; }            // ...and has come back to the very top: show it again
  if (!atTop) rewinding = false;
  if (fixedP != null) pCur = t;
  else if (rewinding) {
    pCur = Math.max(0, Math.min(pCur, LOGO_P) - LOGO_P / REWIND_S * dt);
    if (pCur <= 0) { rewinding = false; wait = 0; }
  } else if (pCur < LOGO_P - 1e-6) {                                // play: after a beat on the photo, or at once if scrolled
    wait += dt;
    if (wait >= START_S || !atTop) pCur = Math.min(LOGO_P, pCur + LOGO_P / (!first && !atTop ? FAST_S : t > LOGO_P + .004 ? RUSH_S : PLAY_S) * dt);
  }
  // the logo's trip to the header follows the scroll, with a little inertia (time constant 110 ms)
  else pCur = Math.abs(t - pCur) < .0004 ? t : pCur + (t - pCur) * (1 - Math.exp(-dt / .11));
  // Jumped clean past the opening (a menu link, a fling): finish at once, so the logo is not left crossing the content.
  if (fixedP == null && window.scrollY > opening.offsetTop + opening.offsetHeight - window.innerHeight * .5) pCur = 1;
  if (pCur !== pDrawn) { render(pCur); pDrawn = pCur; }       // nothing to do while the page is still...
  else if (pCur > TB.steam[0] && pCur < TB.steam[1] + .02) drawB(pCur);   // ...except the smoke, which keeps drifting
  requestAnimationFrame(loop);
}
// for the scroll stops (js/stops.js) and for checking progress from the console
window.__cv = { get p() { return pCur; }, get first() { return first; }, get target() { return targetP(); }, get logoY() { return logoY(); }, LOGO_P, PLAY_S };

// ---------- start ----------
async function start() {
  layout();
  addEventListener('resize', () => { layout(); pDrawn = -1; if (reduced) staticPose(); });
  const dayImg = $('#ph-day');
  // Ready when the first photo has loaded; never wait longer than 6 s.
  const ready = new Promise(res => {
    if (dayImg.complete && dayImg.naturalWidth) return res();
    dayImg.addEventListener('load', res, { once: true });
    dayImg.addEventListener('error', res, { once: true });
    setTimeout(res, 6000);
  });

  if (reduced) { body.classList.remove('loading'); return staticPose(); }

  let seen = false;
  try { seen = !!sessionStorage.getItem('cv-seen'); } catch (e) { /* storage blocked: show the loader */ }
  const skipLoader = fixedP != null || params.has('noloader') || (seen && params.get('loader') !== 'hold');
  // ?reveal=: the loader as it stands when it leaves, and the reveal held at that progress (for screenshots)
  if (params.has('reveal')) { await ready; loaderPose(); loaderFrame(FILL_DONE); return reveal(clamp(parseFloat(params.get('reveal')) || 0)); }
  if (!skipLoader) {
    await runLoader(ready);
    await reveal();
    try { sessionStorage.setItem('cv-seen', '1'); } catch (e) { /* private mode */ }
  } else body.classList.remove('loading');
  if (fixedP != null) body.style.overflow = 'hidden';
  // opened at the very top: start from the photo and play. Opened further down (a reload, a link): already finished.
  pCur = fixedP ?? (window.scrollY - opening.offsetTop <= 2 ? 0 : targetP());
  // the page stays at the top while the sequence plays for the first time, until the logo stands finished
  addLock(() => (first && fixedP == null && window.scrollY - opening.offsetTop <= 2 && pCur < LOGO_P - 1e-6 ? opening.offsetTop : null));
  requestAnimationFrame(loop);
}

// Reduced motion: the day photo with its title, the finished logo already in the header, nothing pinned.
function staticPose() {
  render(0);
  for (const b of beans) setBean(b, b.cx, b.cy, 1, 1);
  logo.style.opacity = 0; slot.style.opacity = 1; wordmark.style.opacity = 1; header.style.setProperty('--hdr', 1);
  hint.style.opacity = 0;
}

start();
