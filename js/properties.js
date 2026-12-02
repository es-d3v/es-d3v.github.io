// Caffeine Villas — each home opens with a drawn icon that turns into its photo.
//   Heritage: a house with two lanterns  -> the lantern-lit pavilion
//   Crater:   a fire in a ring, the flame breaking the ring's top -> the ring lies flat and becomes the campfire
//   Beans:    two coffee beans -> their outlines become the two blocks, their centre lines the two posts
// Every line is a list of points; the icon's points travel to where the same feature sits in the photo.
// Freeze one for checking with ?noloader=1&prop=crater:0.5 (name : progress 0..1).
const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const frac = x => x - Math.floor(x);

const N = 56;                 // points per line
const PW = 1600, PH = 1067;   // the photos' coordinate space (all three are 3:2)

// ---------- shapes, each returned as N points ----------
function resample(pts, closed) {
  const p = closed ? [...pts, pts[0]] : pts, seg = [];
  let total = 0;
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); total += l; }
  const out = [], n = closed ? N : N - 1;
  for (let k = 0; k < N; k++) {
    let d = total * k / n, i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const t = seg[i] ? clamp(d / seg[i]) : 0;
    out.push([lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t)]);
  }
  return out;
}
const line = (...pts) => resample(pts, false);
const loop = (...pts) => resample(pts, true);
const rect = (x1, y1, x2, y2) => loop([x1, y1], [x2, y1], [x2, y2], [x1, y2]);
function arc(cx, cy, rx, ry, a0, a1) {            // degrees; 0 = right, 90 = down
  return Array.from({ length: N }, (_, k) => { const a = lerp(a0, a1, k / (N - 1)) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
}
function oval(cx, cy, rx, ry, rot = 0) {          // closed; starts at the top and runs clockwise
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  return Array.from({ length: N }, (_, k) => {
    const a = (-90 + 360 * k / N) * Math.PI / 180, x = rx * Math.cos(a), y = ry * Math.sin(a);
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
}
// The crease of a coffee bean: one smooth S from end to end, fading to nothing at both tips.
function crease(cx, cy, half, amp, rot = 0) {
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  return Array.from({ length: N }, (_, k) => {
    const t = k / (N - 1), y = lerp(-half, half, t), x = amp * Math.sin(t * 2 * Math.PI) * Math.sin(t * Math.PI) ** .6;
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
}

// ---------- the three homes ----------
// icon: in a 100 x 100 box. to: where that feature is in the photo (1600 x 1067).
// focus: the part of the photo that must stay in view on any screen. closed / fill: how the line is drawn.
// A flame is not a fixed shape: it is described by where it stands (cx, base), how tall (tip), how wide (w) and how it leans,
// and is redrawn every frame so it can lick and sway.
const PROPS = {
  heritage: {
    focus: [380, 190, 1230, 980],
    strokes: [
      { icon: line([8, 46], [50, 14], [92, 46]), to: line([204, 392], [800, 208], [1367, 392]) },                    // roof
      { icon: line([8, 46], [92, 46]), to: line([204, 397], [1367, 397]) },                                        // eave
      { icon: line([30, 46], [30, 84]), to: line([510, 407], [510, 800]) },                                        // left pillar
      { icon: line([36, 46], [36, 84]), to: line([554, 407], [554, 800]) },
      { icon: line([64, 46], [64, 84]), to: line([1052, 404], [1052, 800]) },                                      // right pillar
      { icon: line([70, 46], [70, 84]), to: line([1102, 404], [1102, 800]) },
      { icon: line([22, 84], [78, 84]), to: line([461, 783], [1150, 783]) },                                       // seats
      { icon: line([40, 90], [60, 90]), to: line([650, 945], [958, 945]) },                                        // steps
      { icon: rect(44, 60, 56, 84), to: rect(762, 558, 846, 696), closed: true },                                  // door
      { icon: line([19, 46], [19, 55]), to: line([404, 400], [404, 458]) },                                        // left lantern
      { icon: oval(19, 61, 4, 6), to: oval(404, 485, 15, 27), closed: true, fill: true },
      { icon: line([81, 46], [81, 55]), to: line([1204, 400], [1204, 462]) },                                      // right lantern
      { icon: oval(81, 61, 4, 6), to: oval(1204, 489, 15, 27), closed: true, fill: true },
    ],
  },
  crater: {
    focus: [150, 520, 1440, 1067],
    embers: 14,
    strokes: [
      { icon: arc(50, 56, 36, 36, -68, 248), to: arc(792, 883, 637, 177, -79, 259) },                              // the ring, open at the top
      { icon: arc(50, 56, 30, 30, -64, 244), to: arc(796, 858, 494, 102, -76, 256) },                              // its inner edge
      { icon: oval(50, 72, 12, 3.6), to: oval(798, 833, 143, 46), closed: true },                                  // the fire bowl
      // the fire: a tall tongue through the gap in the ring, two shorter ones beside it, and a bright heart
      { flame: { icon: { cx: 50, base: 72, tip: 8, w: 9.5, lean: 1.5 }, to: { cx: 802, base: 833, tip: 540, w: 36, lean: 6 }, speed: 1, phase: 0, sway: 1 }, fill: .26 },
      { flame: { icon: { cx: 44.5, base: 72, tip: 27, w: 5.4, lean: -5 }, to: { cx: 783, base: 833, tip: 630, w: 19, lean: -16 }, speed: 1.35, phase: 2.1, sway: 1.3 }, fill: .2 },
      { flame: { icon: { cx: 56, base: 72, tip: 33, w: 5, lean: 4.5 }, to: { cx: 823, base: 833, tip: 660, w: 17, lean: 14 }, speed: 1.2, phase: 4.2, sway: 1.25 }, fill: .2 },
      { flame: { icon: { cx: 50, base: 72, tip: 40, w: 3.8, lean: 0 }, to: { cx: 802, base: 833, tip: 705, w: 13, lean: 0 }, speed: 1.7, phase: 1.1, sway: .8 }, fill: .6, bare: true },
    ],
  },
  beans: {
    focus: [0, 215, 1560, 1010],
    strokes: [
      { icon: oval(30, 50, 17, 28, -8), to: loop([375, 232], [704, 446], [604, 446], [604, 900], [137, 900], [137, 430], [0, 425]), closed: true },      // left bean -> left block
      { icon: crease(30, 50, 26, 5.2, -8), to: line([692, 446], [692, 992]) },                                                                       // its crease -> left post
      { icon: oval(70, 50, 17, 28, 8), to: loop([1206, 250], [1550, 454], [1425, 454], [1425, 904], [988, 904], [988, 446], [890, 446]), closed: true }, // right bean -> right block
      { icon: crease(70, 50, 26, 5.2, 8), to: line([898, 454], [898, 996]) },                                                                        // its crease -> right post
    ],
  },
};

// One tongue of flame, as N points: starts at its sharp tip, runs down one side, round the base and back up the other.
// A ripple climbs it from the base to the tip, so the tip whips while the base stays put.
function tongue(f, time, opt) {
  const t = time * opt.speed, h = f.base - f.tip;
  const tipY = f.tip + h * (.05 * Math.sin(t * 3.1 + opt.phase) + .03 * Math.sin(t * 7.3 + opt.phase * 2));     // it stretches and shrinks
  const width = f.w * (1 + .1 * Math.sin(t * 4.3 + opt.phase));
  const centre = u => {                                   // u: 0 at the tip, 1 at the base
    const up = 1 - u;
    return f.cx + f.lean * up ** 1.4
      + opt.sway * f.w * (.55 * Math.sin(t * 5.2 - u * 5 + opt.phase) + .28 * Math.sin(t * 9.4 - u * 9 + opt.phase * 1.7)) * up ** 1.3;
  };
  // half-width: a cusp at the tip (so it ends in a point), fullest low down, tucked in slightly at the base
  const half = u => width * Math.pow(u, 1.45) * (1.85 - 1.05 * u * u);
  const pts = [], side = N / 2;
  for (let k = 0; k < side; k++) { const u = k / (side - 1); pts.push([centre(u) + half(u), lerp(tipY, f.base, u)]); }
  for (let k = 0; k < side; k++) { const u = 1 - k / side; pts.push([centre(u) - half(u), lerp(tipY, f.base, u)]); }
  return pts;
}
const mixFlame = (a, b, m) => ({ cx: lerp(a.cx, b.cx, m), base: lerp(a.base, b.base, m), tip: lerp(a.tip, b.tip, m), w: lerp(a.w, b.w, m), lean: lerp(a.lean, b.lean, m) });

// ---------- set up ----------
const NS = 'http://www.w3.org/2000/svg';
const items = [...document.querySelectorAll('.prop')].map(section => {
  const def = PROPS[section.dataset.prop], svg = section.querySelector('.prop-lines');
  const paths = def.strokes.map(s => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('pathLength', '1');
    if (s.fill) p.classList.add('fill');
    if (s.bare) p.style.stroke = 'none';
    svg.appendChild(p);
    return p;
  });
  const embers = Array.from({ length: def.embers || 0 }, (_, i) => {
    const c = document.createElementNS(NS, 'circle');
    c.classList.add('ember');
    svg.appendChild(c);
    const r = j => frac(Math.sin((i + 1) * (12.9898 + j * 7.13)) * 43758.5453);
    return { el: c, life: 1.4 + 1.6 * r(1), offset: r(2) * 3, side: (r(3) - .5) * 2, drift: (r(4) - .5) * 2, size: .6 + .8 * r(5), wob: 2 + 4 * r(6) };
  });
  return { section, def, svg, paths, embers, stage: section.querySelector('.prop-stage'), photo: section.querySelector('.prop-photo'),
           title: section.querySelector('.prop-title'), on: false };
});

function layout(it) {
  const vw = it.stage.clientWidth, vh = it.stage.clientHeight, [fx1, fy1, fx2, fy2] = it.def.focus;
  // Fill the screen if the important part still fits; otherwise shrink until it does.
  const cover = Math.max(vw / PW, vh / PH);
  const sc = Math.max(Math.min(vw / PW, vh / PH), Math.min(cover, vw / (fx2 - fx1), vh / (fy2 - fy1)));
  const w = PW * sc, h = PH * sc;
  let ox = vw / 2 - (fx1 + fx2) / 2 * sc, oy = vh * (h < vh ? .44 : .5) - (fy1 + fy2) / 2 * sc;
  ox = w >= vw ? clamp(ox, vw - w, 0) : (vw - w) / 2;
  oy = h >= vh ? clamp(oy, vh - h, 0) : oy;
  Object.assign(it.photo.style, { inset: 'auto', left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px', maxWidth: 'none', objectFit: 'fill',
    transformOrigin: `${(fx1 + fx2) / 2 * sc}px ${(fy1 + fy2) / 2 * sc}px`,
    maskImage: h < vh ? 'linear-gradient(180deg, transparent 0, #000 14%, #000 86%, transparent 100%)' : 'none' });
  it.photo.style.webkitMaskImage = it.photo.style.maskImage;
  it.svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  const S = Math.min(vw, vh) * (vw < 700 ? .56 : .38), ix = vw / 2 - S / 2, iy = vh * .4 - S / 2, u = S / 100;
  const place = (f, kx, ky, x0, y0) => ({ cx: x0 + f.cx * kx, base: y0 + f.base * ky, tip: y0 + f.tip * ky, w: f.w * kx, lean: f.lean * kx });
  it.geo = { vw, vh, iconBottom: iy + S, unit: u,
    from: it.def.strokes.map(s => s.flame ? place(s.flame.icon, u, u, ix, iy) : s.icon.map(([x, y]) => [ix + x * u, iy + y * u])),
    to: it.def.strokes.map(s => s.flame ? place(s.flame.to, sc, sc, ox, oy) : s.to.map(([x, y]) => [ox + x * sc, oy + y * sc])) };
  it.tw = it.title.offsetWidth; it.th = it.title.offsetHeight;
  it.gutter = parseFloat(getComputedStyle(it.section.nextElementSibling.querySelector('.prop-text')).paddingLeft) || 24;
}

// enter: how far the screen has risen into view (0..1). q: progress through the pinned stretch (0..1).
function render(it, time) {
  const g = it.geo, r = it.section.getBoundingClientRect(), span = it.section.offsetHeight - g.vh;
  const enter = clamp(1 - r.top / g.vh), q = span > 0 ? clamp(-r.top / span) : 0;
  const draw = q > 0 ? 1 : smooth(.2, .95, enter), fade = 1 - smooth(.6, .86, q);
  let fire = null;                                   // the tallest tongue, for the embers to rise from

  it.def.strokes.forEach((s, i) => {
    const m = easeInOut(clamp((q - .08 - i * .01) / .44)), a = g.from[i], b = g.to[i];
    let pts;
    if (s.flame) {
      const f = mixFlame(a, b, m);
      if (!fire) fire = f;
      pts = tongue(f, time, s.flame);
    } else pts = a.map((p, k) => [lerp(p[0], b[k][0], m), lerp(p[1], b[k][1], m)]);
    let d = '';
    for (let k = 0; k < pts.length; k++) d += (k ? 'L' : 'M') + pts[k][0].toFixed(1) + ' ' + pts[k][1].toFixed(1);
    const p = it.paths[i];
    p.setAttribute('d', d + (s.closed || s.flame ? 'Z' : ''));
    p.style.strokeWidth = lerp(g.vw < 700 ? 2 : 2.6, 1.5, m) + 'px';
    p.style.strokeLinejoin = s.flame ? 'miter' : 'round';                       // a flame keeps its point
    p.style.strokeDasharray = draw < 1 ? '1' : 'none';
    p.style.strokeDashoffset = 1 - smooth(i * .03, .6 + i * .03, draw);
    if (s.fill) {
      const glow = s.flame ? s.fill * (1 + .25 * Math.sin(time * 6.3 * s.flame.speed + s.flame.phase)) : .55 + .25 * Math.sin(time * 2.6 + i);
      p.style.fillOpacity = draw < 1 ? 0 : glow * lerp(1, .6, m);
    }
  });

  // embers: sparks that leave the fire, drift up and go out
  for (const e of it.embers) {
    const life = frac((time + e.offset) / e.life), h = fire.base - fire.tip, up = 1 - Math.pow(1 - life, 1.6);
    const x = fire.cx + e.side * fire.w * (.5 + life) + e.drift * fire.w * 2.2 * life + Math.sin(time * e.wob + e.offset * 9) * fire.w * .35 * life;
    const y = fire.base - h * (.35 + 1.05 * up);
    e.el.setAttribute('cx', x.toFixed(1)); e.el.setAttribute('cy', y.toFixed(1));
    e.el.setAttribute('r', (Math.max(.8, fire.w * .075) * e.size * (1 - .5 * life)).toFixed(2));
    e.el.style.opacity = draw < 1 ? 0 : Math.sin(Math.PI * Math.min(1, life * 1.15)) ** .7 * .9;
  }
  it.svg.style.opacity = fade;

  const show = smooth(.4, .78, q);
  it.photo.style.opacity = show;
  it.photo.style.transform = `scale(${lerp(1.07, 1, smooth(.4, 1, q))})`;
  it.stage.style.setProperty('--veil', smooth(.5, .86, q));

  const tt = smooth(.5, .9, q);                     // the name moves from under the icon to the photo's corner
  const x = lerp(g.vw / 2 - it.tw / 2, it.gutter, tt), y = lerp(g.iconBottom + g.vh * .03, g.vh - it.th - g.vh * .09, tt);
  it.title.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  it.title.style.opacity = smooth(.3, .85, enter);
}

function staticPose(it) {                           // reduced motion: the photo with its name, nothing moving
  layout(it);
  it.photo.style.opacity = 1;
  it.stage.style.setProperty('--veil', 1);
  it.title.style.transform = `translate(${it.gutter}px, ${it.geo.vh - it.th - it.geo.vh * .09}px)`;
}

if (reduced) {
  items.forEach(staticPose);
  addEventListener('resize', () => items.forEach(staticPose));
} else {
  items.forEach(layout);
  addEventListener('resize', () => items.forEach(layout));
  document.fonts && document.fonts.ready.then(() => items.forEach(layout));
  // only animate the homes that are on screen
  const io = new IntersectionObserver(es => es.forEach(e => { items.find(it => it.section === e.target).on = e.isIntersecting; }), { rootMargin: '20% 0px' });
  items.forEach(it => { io.observe(it.section); render(it, 0); });
  (function tick(now) {
    for (const it of items) if (it.on) render(it, now / 1000);
    requestAnimationFrame(tick);
  })(0);
  // ?prop=name:progress jumps straight to that moment
  const want = params.get('prop');
  if (want) {
    const [name, at] = want.split(':'), it = items.find(i => i.section.dataset.prop === name);
    if (it) addEventListener('load', () => scrollTo(0, it.section.getBoundingClientRect().top + scrollY + (it.section.offsetHeight - innerHeight) * clamp(parseFloat(at) || 0)));
  }
}
