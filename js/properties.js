// Caffeine Villas — each home opens with a drawn icon that turns into its photo.
//   Heritage: a house with two hanging lanterns, flames lit -> the lantern-lit pavilion
//   Crater:   a fire in a ring, the flame breaking the ring's top -> the ring lies flat and becomes the campfire
//   Beans:    a stretched yin-yang whose dots are coffee beans, turning -> it stops, rounds, cracks and bursts into droplets
//             that flow to the outline of the two blocks and the link, land as blobs and stretch out into its lines, details and all
// Heritage and Crater: every line is a list of points; the icon's points travel to where the same feature sits in the photo.
// Two places use it:
//   a home's own page: the film opens full screen on the icon turning into the photo, by the clock, once the loader has gone
//                      (the "film" mode: everything below works as it always has)
//   the main page:     three cards in one section (#homes), each card one link. A card rests on its icon. With a mouse,
//                      hovering it (or keyboard focus) plays the change forward; on a touch screen it plays as the top of
//                      its picture passes a line two thirds of the way down the screen, scrolling down. The forward run
//                      always finishes; when the card is no longer asked for (the pointer has left, or the picture has gone
//                      back down past the line) it rests a moment on the photo and runs the same frames back, twice as fast.
//                      Cards move independently, and nothing runs while none does. A click or tap is a plain link.
// Freeze one for checking with ?noloader=1&prop=crater:0.5 (name : progress 0..1); ?touch=1 makes the cards act as on a
// touch screen.

const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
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

// A hanging lantern: chain, cap, glass, base and drop, with a flame inside and a soft halo round it.
// x: where it hangs in the icon. px, pyTop, py: the same lamp in the photo (its x, where its chain starts, its top).
function lantern(x, px, pyTop, py) {
  const X = d => x + d, P = d => px + d;
  return [
    { icon: oval(x, 59.6, 8.5, 10), to: oval(px, py + 27, 36, 46), closed: true, fill: .13, bare: true },            // halo
    { icon: line([x, 46], [x, 51]), to: line([px, pyTop], [px, py - 8]), w: .75 },                                  // chain
    { icon: loop([X(-2.6), 53.6], [X(-1.5), 51], [X(1.5), 51], [X(2.6), 53.6]),
      to: loop([P(-10), py], [P(-6), py - 8], [P(6), py - 8], [P(10), py]), closed: true, fill: .9, steady: true, w: .75 },   // cap
    { icon: loop([X(-2.6), 53.6], [X(2.6), 53.6], [X(4.4), 57.2], [X(2.5), 65], [X(-2.5), 65], [X(-4.4), 57.2]),
      to: loop([P(-13), py], [P(13), py], [P(17), py + 12], [P(10), py + 54], [P(-10), py + 54], [P(-17), py + 12]), closed: true, w: .75 },   // glass
    { icon: line([X(-3.5), 65], [X(3.5), 65]), to: line([P(-12), py + 54], [P(12), py + 54]), w: .75 },             // base
    { icon: line([x, 65], [x, 67.8]), to: line([px, py + 54], [px, py + 62]), w: .75 },                             // drop
    { flame: { icon: { cx: x, base: 63.7, tip: 56.4, w: 1.4, lean: 0 }, to: { cx: px, base: py + 47, tip: py + 10, w: 6, lean: 0 },
               speed: 1.3, phase: x, sway: .4 }, fill: .85, bare: true },                                           // the flame
  ];
}

// ---------- Beans: the line drawing the droplets land on ----------
// Every line of the front of the two blocks and the link between them, in photo space (1600 x 1067), read off a gridded copy of
// the photo. Lines are grouped into features; a feature's droplets land along it in order and draw its lines in as they arrive.
// fine: details only a few pixels big on a phone (louvres, railing bars), left out on narrow screens. Plants and trees are not drawn.
const hl = (y, x1, x2) => [[x1, y], [x2, y]];
const vl = (x, y1, y2) => [[x, y1], [x, y2]];
const box = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]];
const frameOpen = (x1, y1, x2, y2) => [[x1, y2], [x1, y1], [x2, y1], [x2, y2]];        // a door or window: open at the foot
const bars = (x1, x2, step, y1, y2, skip = () => false) => { const out = []; for (let x = x1; x < x2; x += step) if (!skip(x)) out.push(vl(x, y1, y2)); return out; };
const slats = (panels, y1, y2, step) => panels.flatMap(([a, b]) => { const out = []; for (let y = y1; y < y2; y += step) out.push(hl(y, a, b)); return out; });
const BEANS_OUTLINE = [
  // the left block
  { lines: [[[375, 232], [704, 446], [604, 446], [604, 900], [137, 900], [137, 430], [0, 425], [375, 232]]] },  // roof, eaves and walls
  { lines: [[[378, 260], [598, 393], [147, 390], [378, 260]]] },                                                  // the gable
  { lines: [[[380, 262], [372, 388]], [[190, 389], [379, 287]], [[263, 324], [366, 386]], [[551, 392], [381, 287]], [[487, 327], [378, 386]]] },   // its truss
  { lines: [hl(413, 178, 584)] },                                                                                 // the beam under it
  { lines: [vl(143, 405, 656), vl(178, 413, 656), vl(586, 410, 656), vl(602, 405, 656)] },                         // upstairs columns
  { lines: [[[120, 648], [120, 566], [605, 566], [605, 648]], hl(648, 120, 605), box(102, 656, 611, 672)] },        // balcony rail and floor
  { fine: true, lines: bars(136, 600, 18, 568, 646) },                                                            // its bars
  { lines: [frameOpen(325, 545, 380, 656), frameOpen(413, 546, 468, 656)] },                                       // upstairs doors
  { lines: [frameOpen(203, 544, 301, 650), vl(236, 544, 650), vl(269, 544, 650), frameOpen(489, 547, 582, 650), vl(520, 547, 650), vl(552, 547, 650)] },   // upstairs windows
  { fine: true, lines: slats([[207, 232], [240, 265], [273, 297], [493, 516], [524, 548], [556, 578]], 556, 640, 14) },   // their louvres
  { lines: [hl(700, 150, 565)] },                                                                                 // ground-floor lintel
  { lines: [vl(110, 700, 770), vl(141, 700, 770), vl(565, 700, 772), vl(597, 700, 772)] },                         // ground-floor columns
  { lines: [box(93, 770, 145, 895), box(561, 772, 596, 895)] },                                                   // their stone bases
  { lines: [frameOpen(500, 790, 560, 895), vl(530, 790, 895)] },                                                  // ground-floor window (the rest is behind the tree)
  { fine: true, lines: slats([[504, 527], [533, 556]], 802, 890, 13) },
  { lines: [hl(895, 77, 597), [[82, 895], [82, 970], [590, 970], [590, 900]]] },                                  // plinth
  { lines: [hl(935, 258, 415), hl(948, 250, 415), hl(962, 240, 415)] },                                           // front steps
  // the right block
  { lines: [[[1206, 250], [1550, 454], [1425, 454], [1425, 904], [988, 904], [988, 446], [890, 446], [1206, 250]]] },
  { lines: [[[1206, 275], [1428, 407], [998, 402], [1206, 275]]] },
  { lines: [[[1205, 277], [1214, 401]], [[1044, 402], [1206, 301]], [[1100, 340], [1211, 400]], [[1386, 406], [1209, 301]], [[1318, 345], [1220, 400]]] },
  { lines: [hl(425, 1002, 1398)] },
  { lines: [vl(985, 415, 667), vl(1002, 420, 667), vl(1400, 420, 667), vl(1420, 415, 667)] },
  { lines: [[[985, 657], [985, 578], [1435, 578]], hl(657, 985, 1435), box(975, 667, 1462, 683)] },
  { fine: true, lines: bars(1000, 1430, 18, 580, 655) },
  { lines: [frameOpen(1104, 555, 1157, 667), frameOpen(1190, 556, 1247, 667)] },
  { lines: [frameOpen(1008, 555, 1083, 657), vl(1046, 555, 657), frameOpen(1262, 557, 1358, 657), vl(1294, 557, 657), vl(1326, 557, 657)] },
  { fine: true, lines: slats([[1023, 1044], [1050, 1078], [1267, 1290], [1298, 1322], [1331, 1354]], 567, 650, 14) },
  { lines: [hl(715, 1027, 1417)] },
  { lines: [vl(992, 700, 777), vl(1027, 715, 777), vl(1418, 715, 780), vl(1450, 700, 780)] },
  { lines: [box(992, 777, 1028, 897), box(1420, 780, 1468, 897)] },
  { lines: [frameOpen(1105, 800, 1157, 897), frameOpen(1180, 800, 1250, 937), vl(1215, 800, 937)] },               // ground-floor doors
  { lines: [frameOpen(1030, 795, 1072, 897), frameOpen(1265, 792, 1340, 897), vl(1302, 792, 897)] },               // and windows
  { fine: true, lines: slats([[1035, 1067], [1270, 1298], [1307, 1335]], 806, 890, 13) },
  { lines: [hl(900, 960, 1470), [[965, 900], [965, 995], [1485, 995], [1485, 900]]] },
  { lines: [hl(940, 1165, 1312), hl(955, 1157, 1322), hl(970, 1149, 1333), hl(985, 1141, 1344)] },
  // the link between them: its roof, the two tall posts, its balcony
  { lines: [[[668, 478], [918, 482], [898, 612], [702, 612], [668, 478]]] },
  { lines: [[[696, 446], [684, 992]], [[896, 454], [908, 996]]] },
  { lines: [hl(622, 615, 955), hl(697, 615, 955), hl(707, 615, 955)] },
  { fine: true, lines: bars(630, 950, 20, 624, 695, x => (x >= 686 && x <= 700) || (x >= 890 && x <= 912)) },
];

// ---------- the three homes ----------
// icon: in a 100 x 100 box. to: where that feature is in the photo (1600 x 1067).
// play: seconds the change takes for this home (PLAY_S if not given). windows: when the lines fade, the photo comes up and
// zooms, the veil darkens and the name moves, as ranges of progress q (WINDOWS if not given).
// focus: the part of the photo that must stay in view on any screen. closed / fill: how the line is drawn.
// A flame is not a fixed shape: it is described by where it stands (cx, base), how tall (tip), how wide (w) and how it leans,
// and is redrawn every frame so it can lick and sway.
const PROPS = {
  heritage: {
    focus: [380, 190, 1230, 980],
    cardIcon: .8,                       // in a card the house fills most of the picture's height (others: half)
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
      ...lantern(19, 404, 400, 458),                                                                               // left lantern
      ...lantern(81, 1204, 400, 462),                                                                              // right lantern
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
  // Beans has no morphing strokes: a spinning yin-yang of two coffee beans bursts into droplets that pour into the line drawing
  // (see "Beans: the burst" below). It takes longer, so the photo and the name wait until the drawing is complete.
  beans: {
    focus: [0, 215, 1560, 1010],
    play: 4.3,
    // the photo's settle-in zoom is over before it shows, so it lies exactly under the lines it takes over from
    // the name stays in the middle while the drawing forms and moves to its corner as the photo comes up, like the other homes
    windows: { fade: [.78, .95], photo: [.735, .9], zoom: [.5, .735], veil: [.76, .93], title: [.76, .97] },
    burst: { step: 260, most: 340, outline: BEANS_OUTLINE },          // a droplet per 260 photo px of line, 340 at most
    strokes: [],
  },
};
const WINDOWS = { fade: [.62, .88], photo: [.48, .82], zoom: [.48, 1], veil: [.55, .88], title: [.52, .9] };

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

// ---------- Beans: the burst ----------
// At rest: a yin-yang stretched into an ellipse, its two dots small coffee beans, the whole thing turning and the beans spinning
// the other way. When it plays: it slows to a fixed angle, rounds into a circle, cracks, bursts into droplets, and each droplet
// flows on a curve to its own point on the line drawing of the building. Every line is made of its droplets: each lands as a
// blob, then runs out along the line both ways to the ends of its own stretch, thinning and turning gold as it goes, until
// the stretches meet and the drawing is whole.
// Everything is worked out from (q, time, enter) with seeded random numbers, so it can be frozen at any q or run backwards;
// the one thing remembered is how long the disc has been turning at rest.
const rnd = (i, j) => frac(Math.sin((i + 1) * (12.9898 + j * 7.13)) * 43758.5453);
const easeOut = t => 1 - (1 - t) * (1 - t);
const ptsD = pts => pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(3) + ' ' + p[1].toFixed(3)).join('');
const B = {                    // the burst's clock, as progress q of the play
  spin: 40, beanSpin: -110,    // degrees a second at rest: the body one way, the beans faster the other
  angle: -35, beanAngle: 30,   // where they come to rest
  settle: [0, .2], round: [.09, .22],
  crack: [.2, .255], crackGrow: .045, tremble: [.21, .3],
  burst: [.3, .33], gone: [.3, .325],                    // droplets appear in the first window; the disc fades over the second
  blast: .32, blastT: .45,                                // the share of its way a droplet covers in the burst, and of its time
  arrive: [.465, .57], span: [.03, .07],               // when a feature's droplets land, and how spread out
  spread: .07,                                          // how long a landed droplet takes to run out into its stretch of line
  stretch: 1.55,                                          // the yin-yang's long axis over its short one, at rest
};
// The dark half of a unit yin-yang: the right half, plus the lower head, less the upper head. inDark() is the same shape as a test.
const YY_DARK = 'M0 -1A1 1 0 0 1 0 1A.5 .5 0 0 1 0 0A.5 .5 0 0 0 0 -1Z';
const inDark = (x, y) => Math.hypot(x, y - .5) < .5 || (x > 0 && Math.hypot(x, y + .5) >= .5);

function el(tag, cls, parent) {
  const e = document.createElementNS(NS, tag);
  if (cls) e.setAttribute('class', cls);
  parent.appendChild(e);
  return e;
}

// Creates the yin-yang, the cracks, the outline paths and the droplets, all hidden until render() shows them.
function burstSetup(def, svg) {
  const lines = el('g', 'bb-lines', svg), disc = el('g', 'yy', svg), drops = el('g', 'bb-drops', svg);
  disc.style.opacity = 0; drops.style.display = 'none';
  const body = el('g', '', disc);
  el('circle', 'yy-a', body).setAttribute('r', 1);
  el('path', 'yy-b', body).setAttribute('d', YY_DARK);
  // cracks: jagged lines from near the middle out past the rim, each growing from its inner end
  const cracks = Array.from({ length: 7 }, (_, k) => {
    const r = j => rnd(500 + k, j), a0 = (k + r(1) * .7) * Math.PI * 2 / 7, pts = [];
    for (let s = 0; s <= 6; s++) {
      const rad = lerp(.06 + .16 * r(2), 1.04, s / 6), a = a0 + (s ? (r(3 + s) - .5) * .5 : 0);
      pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
    }
    const p = el('path', 'yy-crack', body);
    p.setAttribute('d', ptsD(pts)); p.setAttribute('pathLength', '1');        // (no non-scaling stroke: it breaks the dash)
    p.style.strokeDasharray = '1 2';
    return { el: p, at: lerp(B.crack[0], B.crack[1], r(10)) };
  });
  const rim = el('circle', 'yy-rim', body);
  rim.setAttribute('r', 1); rim.setAttribute('vector-effect', 'non-scaling-stroke');
  // the two dots are coffee beans, each in the other half's colour, kept round (outside the stretch) and spun on their own
  const bean = (fill, line) => {
    const g = el('g', '', disc);
    el('path', fill, g).setAttribute('d', ptsD(oval(0, 0, .64, 1)) + 'Z');
    const c = el('path', line, g);
    c.setAttribute('d', ptsD(crease(0, 0, .92, .22))); c.setAttribute('vector-effect', 'non-scaling-stroke');
    return g;
  };
  const beans = [bean('yy-a', 'yy-crease-b'), bean('yy-b', 'yy-crease-a')];        // in the dark head (0, .5), in the light head (0, -.5)
  // the outline, in photo space: lines grouped by feature, each with its length; the droplets make the lines themselves
  const feats = def.outline.map(f => {
    const parts = f.lines.map(pts => {
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      return { pts, len };
    });
    return { fine: !!f.fine, parts, len: parts.reduce((s, p) => s + p.len, 0), cy: f.lines.flat().reduce((s, p) => s + p[1], 0) / f.lines.flat().length };
  });
  // each droplet is two shapes: the filled drop that flies (in front) and the stretch of line it becomes (in the lines group);
  // they are made as the layout needs them
  return { disc, body, rim, cracks, beans, drops, lines, pool: [], feats };
}

// The point at length l along a polyline (screen points pts, running lengths cum), and the segment it falls in.
function pointAt(pts, cum, l) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < l) i++;
  const t = cum[i] > cum[i - 1] ? clamp((l - cum[i - 1]) / (cum[i] - cum[i - 1])) : 0;
  return { i, p: [lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)] };
}
// The piece of that polyline from length l1 to l2, as path data.
function piece(pts, cum, l1, l2) {
  const a = pointAt(pts, cum, l1), b = pointAt(pts, cum, l2), out = [a.p];
  for (let i = a.i; i < b.i; i++) out.push(pts[i]);               // the corners in between: the piece bends round them
  out.push(b.p);
  return out.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
}

// A colour token as [r, g, b], read once from the page's styles.
function rgb(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = v.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (m) return [1, 2, 3].map(k => parseInt(m[k], 16));
  const n = v.match(/\d+(\.\d+)?/g);
  return n ? n.slice(0, 3).map(Number) : [176, 134, 42];
}

// Placed afresh on every layout: where the disc sits, the outline in screen space, and every droplet's start, path, timing
// and the stretch of line it becomes.
function burstLayout(it, sc, ox, oy, cx, cy, u) {
  const b = it.burst, g = it.geo, narrow = g.vw < 700;
  const R = 36 * u;                                       // the disc's radius once round; stretched, its long half-axis is R * 1.245
  Object.assign(g, { cx, cy, R });
  if (!b.tone) b.tone = { a: rgb('--gold-light'), b: rgb('--gold-mark') };
  const P = ([x, y]) => [ox + x * sc, oy + y * sc];
  const live = b.feats.filter(f => !f.fine || !narrow);    // on a phone the louvres and railing bars are left out
  // every line gets its own droplets: one per `step` of its length (at least one), the step raised until they fit in `most`
  let step = it.def.burst.step;
  const need = st => live.reduce((s, f) => s + f.parts.reduce((t, p) => t + Math.max(1, Math.round(p.len / st)), 0), 0);
  while (need(step) > it.most) step *= 1.1;
  const n = need(step);
  while (b.pool.length < n) {
    const drop = el('path', 'drop-a', b.drops), seg = el('path', 'bb-seg', b.lines);
    drop.style.display = 'none'; seg.style.display = 'none';
    b.pool.push({ drop, seg });
  }
  b.pool.forEach((p, k) => { p.seg.style.display = 'none'; p.drop.style.display = 'none'; p.used = k < n; });
  const rMin = clamp(.55 * u, 1.5, 2.6);                   // sizes run about 1 : 4 from here, bigger for more line to make
  const ang = B.angle * Math.PI / 180;
  b.list = []; b.lastA = 0;
  let i = 0;
  live.forEach(f => {
    const fr = j => rnd(300 + b.feats.indexOf(f), j), lineW = f.fine ? .9 : 1.5;
    // higher features land first, so the house pours in from the roof down; along a feature, in order from its start
    const a0 = lerp(B.arrive[0], B.arrive[1], .75 * f.cy / PH + .25 * fr(1)), span = lerp(B.span[0], B.span[1], fr(2));
    let before = 0;
    for (const part of f.parts) {
      const pts = part.pts.map(P), cum = [0];
      for (let m = 1; m < pts.length; m++) cum.push(cum[m - 1] + Math.hypot(pts[m][0] - pts[m - 1][0], pts[m][1] - pts[m - 1][1]));
      const L = cum[cum.length - 1], k = Math.max(1, Math.round(part.len / step));
      for (let j = 0; j < k; j++, i++) {
        const r = m => rnd(i, m);
        // this droplet owns the stretch [lo, hi] of the line and lands inside it, near its middle
        const lo = L * j / k, hi = L * (j + 1) / k, mid = lerp(lo, hi, .5 + (r(13) - .5) * .4);
        const s = (before + part.len * (j + .5) / k) / f.len;
        const a = a0 + span * s + (r(2) - .5) * .015;
        const [tx, ty] = pointAt(pts, cum, mid).p;
        b.lastA = Math.max(b.lastA, a);
        // start inside the disc, on the side facing where it is going; the colour is the half it starts in
        const toward = Math.atan2(ty - cy, tx - cx) + (r(3) - .5) * 1.6, rad = .12 + .8 * Math.sqrt(r(4));
        const lx = rad * Math.cos(toward - ang), ly = rad * Math.sin(toward - ang), dark = inDark(lx, ly);
        const sx = cx + R * rad * Math.cos(toward), sy = cy + R * rad * Math.sin(toward), dx = Math.cos(toward), dy = Math.sin(toward);
        const tb = lerp(B.burst[0], B.burst[1], r(6)), dist = Math.hypot(tx - sx, ty - sy) || 1;
        const off = (r(8) - .5) * .7, nx = -(ty - sy) / dist, ny = (tx - sx) / dist;     // the curve bows to one side
        const out = dist * (.25 + .2 * r(5));                                          // it leaves the disc straight outwards
        const { drop, seg } = b.pool[i];
        drop.setAttribute('class', dark ? 'drop-b' : 'drop-a');
        seg.setAttribute('class', f.fine ? 'bb-seg fine' : 'bb-seg');
        seg.st = undefined;                                                           // its last drawn state: none yet
        b.list.push({ drop, seg, sx, sy, tx, ty, tb, t0: tb, a, pts, cum, lo, hi, mid, lineW, from: dark ? b.tone.b : b.tone.a,
          qx: sx + dx * out + nx * dist * off, qy: sy + dy * out + ny * dist * off,
          r: rMin * (1 + 3 * (.55 * clamp((hi - lo) / (1.2 * R)) + .45 * r(9) ** 1.6)), wob: r(10) < .3 ? 4 + 6 * r(11) : 0, wp: r(12) * 6.3 });
      }
      before += part.len;
    }
  });
}

// Where a droplet is at q, on one curve from the disc to its point: thrown out fast by the burst, slowing as it hangs,
// then flowing on and easing in to land. It never stops on the way.
function dropAt(d, q) {
  const t = clamp((q - d.t0) / (d.a - d.t0)), k = 1 - Math.min(1, t / B.blastT);
  const v = B.blast * (1 - k * k * k) + (1 - B.blast) * smooth(0, 1, t), w = 1 - v;
  return [w * w * d.sx + 2 * w * v * d.qx + v * v * d.tx, w * w * d.sy + 2 * w * v * d.qy + v * v * d.ty];
}

// A droplet as a filled shape around (0, 0), its round head at the front: a circle when slow, a teardrop with a longer tail the
// faster it goes, a little narrower as it stretches.
function dropD(stretch, w) {
  const L = 1 + (stretch - 1) * 1.8, k = clamp((L - 1) / 1.5);
  const c1x = -L * lerp(1, .45, k), c1y = w * lerp(.55, .2, k), c2x = lerp(-.55, -.8, k);
  const f = x => x.toFixed(2);
  return `M${f(-L)} 0C${f(c1x)} ${f(-c1y)} ${f(c2x)} ${f(-w)} 0 ${f(-w)}A1 ${f(w)} 0 0 1 0 ${f(w)}C${f(c2x)} ${f(w)} ${f(c1x)} ${f(c1y)} ${f(-L)} 0Z`;
}

function burstRender(it, q, time, draw) {
  const b = it.burst, g = it.geo, u = g.unit;
  // the disc: turning at rest, coming to its angle, rounding, trembling as it cracks, then gone
  // The turning stops where it is when the play starts and picks up from there when it resets, so nothing jumps: the
  // seconds spent at rest are counted, not the clock. From there the body carries on at the speed it had and slows into
  // its angle (it swings back only if it is under a quarter turn past it), and the beans the same in their own direction.
  if (q > 0) b.off = time - (b.rest || 0); else b.rest = time - (b.off || 0);
  const rest = b.rest || 0, left = (a, back) => a - 360 * Math.floor((a + back) / 360);
  const s = clamp((q - B.settle[0]) / (B.settle[1] - B.settle[0])), s2 = s * s, s3 = s2 * s;
  const T = (B.settle[1] - B.settle[0]) * (it.def.play || PLAY_S);              // the slowing-down, in seconds
  const slow = (from, to, speed) => from * (2 * s3 - 3 * s2 + 1) + T * speed * (s3 - 2 * s2 + s) + to * (3 * s2 - 2 * s3);
  const theta = slow(B.angle + left(B.spin * rest - B.angle, 270), B.angle, B.spin);
  const beta = slow(B.beanAngle + left(B.beanSpin * rest - B.beanAngle, 90), B.beanAngle, B.beanSpin);
  const e = lerp(B.stretch, 1, easeInOut(smooth(B.round[0], B.round[1], q)));
  const gone = smooth(B.gone[0], B.gone[1], q);
  const shake = u * .35 * smooth(B.tremble[0], B.tremble[1], q) * (1 - gone);
  const jx = shake * Math.sin(time * 61), jy = shake * Math.cos(time * 47 + 1);
  const grow = lerp(.6, 1, easeOut(smooth(0, .85, draw))) * (1 + .06 * smooth(B.tremble[1] - .03, B.gone[1], q));     // grows in on entering; swells as it breaks
  const R = g.R * grow, sx = R / Math.sqrt(e), sy = R * Math.sqrt(e), cx = g.cx + jx, cy = g.cy + jy;
  const showDisc = q < B.gone[1];
  b.disc.style.display = showDisc ? '' : 'none';
  if (showDisc) {
    b.disc.style.opacity = smooth(0, .85, draw) * (1 - gone);
    b.body.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${theta.toFixed(2)}) scale(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    b.rim.style.strokeWidth = (g.vw < 700 ? 1 : 1.3) + 'px';
    for (const c of b.cracks) {
      const t = smooth(c.at, c.at + B.crackGrow, q);
      c.el.style.visibility = t > 0 ? 'visible' : 'hidden';
      c.el.style.strokeDashoffset = 1 - t;
      c.el.style.strokeWidth = (lerp(1.2, 2.4, smooth(B.crack[0], B.gone[0], q)) * (g.vw < 700 ? .8 : 1) / R).toFixed(4);   // in disc units
    }
    const th = theta * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th), rb = .17 * R;
    b.beans.forEach((bg, k) => {
      const ly = (k ? -.5 : .5) * sy, x = cx - ly * st, y = cy + ly * ct;
      bg.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(theta + beta).toFixed(2)}) scale(${rb.toFixed(2)})`);
    });
  }
  // the droplets
  const flying = q >= B.burst[0] && q < b.lastA;
  b.drops.style.display = flying ? '' : 'none';
  for (const d of b.list) {
    // in flight: the filled drop, arriving round at three quarters of its size
    const born = smooth(d.tb, d.tb + .02, q), inAir = flying && born > 0 && q < d.a;
    if (inAir) {
      const [x, y] = dropAt(d, q), [px, py] = dropAt(d, q - .006);
      const vx = x - px, vy = y - py, sp = Math.hypot(vx, vy);
      const v = clamp((q - d.t0) / (d.a - d.t0)), inFlight = q > d.t0 ? Math.sin(Math.PI * v) : 0;
      const r = d.r * born * (1 - .25 * smooth(.85, 1, v));
      const stretch = 1 + Math.min(1.2, sp / (d.r * 3));                        // a drop, never a streak
      const w = (1 / Math.pow(stretch, .3)) * (d.wob ? 1 + .2 * Math.sin(time * d.wob + d.wp) * inFlight : 1);
      const dir = sp > .05 ? Math.atan2(vy, vx) : Math.atan2(d.ty - y, d.tx - x);
      d.drop.setAttribute('d', dropD(stretch, w));
      d.drop.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(dir * 180 / Math.PI).toFixed(1)}) scale(${r.toFixed(2)})`);
    }
    if (inAir !== d.air) { d.air = inAir; d.drop.style.display = inAir ? '' : 'none'; }
    // landed: in the same frame the drop goes, its stretch of line appears as a dot of the same size, then runs out both
    // ways to the ends of its stretch, thinning to the line's weight and turning to the line's colour
    const E = q < d.a ? -1 : easeOut(clamp((q - d.a) / B.spread));
    if (E === d.seg.st) continue;                    // unchanged since the last frame: nothing to write
    d.seg.st = E;
    if (E < 0) { d.seg.style.display = 'none'; continue; }
    const half = .25;                                // a dot still has a little length, so every browser paints its caps
    let l1 = lerp(d.mid, d.lo, E), l2 = lerp(d.mid, d.hi, E);
    if (l2 - l1 < 2 * half) { l1 = Math.max(d.lo, d.mid - half); l2 = Math.min(d.hi, d.mid + half); }
    const k = (1 - E) * (1 - E), c = d.from.map((v, j) => Math.round(lerp(b.tone.b[j], v, k)));
    d.seg.setAttribute('d', piece(d.pts, d.cum, l1, l2));
    d.seg.style.strokeWidth = (d.lineW + (1.5 * d.r - d.lineW) * k).toFixed(2) + 'px';
    d.seg.style.stroke = `rgb(${c[0]},${c[1]},${c[2]})`;
    d.seg.style.display = '';
  }
}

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
  const burst = def.burst ? burstSetup(def.burst, svg) : null;                   // Beans: the yin-yang, its droplets and the outline
  const card = section.classList.contains('home-card');                          // a card on the main page, or a home page's film
  return { section, def, svg, paths, embers, burst, card, win: { ...WINDOWS, ...(def.windows || {}) }, stage: section.querySelector('.prop-stage'),
           photo: section.querySelector('.prop-photo'), title: card ? null : section.querySelector('.prop-title'),
           most: card ? 140 : def.burst && def.burst.most,                     // Beans in a card: fewer droplets for the smaller drawing
           on: false, q: 0, time: 0, wait: 0, armed: false, placed: false, fixedQ: null,
           // a card's clock (see "the cards' clock" below); a film uses `on` for "on screen" and none of the rest
           phase: 'rest', hover: false, focus: false, crossed: false, topAt: 0, linger: 0, top: 0, h: 0 };
});
const cards = items.filter(it => it.card), films = items.filter(it => !it.card);

function layout(it) {
  const box = it.card && it.stage.getBoundingClientRect();         // a card: its exact size, so the photo meets every edge
  const vw = it.card ? box.width : it.stage.clientWidth, vh = it.card ? box.height : it.stage.clientHeight, [fx1, fy1, fx2, fy2] = it.def.focus;
  // Fill the screen if the important part still fits; otherwise shrink until it does.
  // A card is 3:2 like the photos, so there the photo simply fills it.
  const cover = Math.max(vw / PW, vh / PH);
  const sc = it.card ? cover : Math.max(Math.min(vw / PW, vh / PH), Math.min(cover, vw / (fx2 - fx1), vh / (fy2 - fy1)));
  const w = PW * sc, h = PH * sc;
  let ox = vw / 2 - (fx1 + fx2) / 2 * sc, oy = vh * (h < vh ? .44 : .5) - (fy1 + fy2) / 2 * sc;
  ox = w >= vw ? clamp(ox, vw - w, 0) : (vw - w) / 2;
  oy = h >= vh ? clamp(oy, vh - h, 0) : oy;
  if (it.card) { ox = (vw - w) / 2; oy = (vh - h) / 2; }
  Object.assign(it.photo.style, { inset: 'auto', left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px', maxWidth: 'none', objectFit: 'fill',
    transformOrigin: `${(fx1 + fx2) / 2 * sc}px ${(fy1 + fy2) / 2 * sc}px`,
    maskImage: h < vh ? 'linear-gradient(180deg, transparent 0, #000 14%, #000 86%, transparent 100%)' : 'none' });
  it.photo.style.webkitMaskImage = it.photo.style.maskImage;
  it.svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  // the icon: in a card, half the card's height (or the home's own cardIcon), in its middle
  const S = Math.min(vw, vh) * (it.card ? it.def.cardIcon || .5 : vw < 700 ? .56 : .38), ix = vw / 2 - S / 2, iy = vh * (it.card ? .5 : .4) - S / 2, u = S / 100;
  const place = (f, kx, ky, x0, y0) => ({ cx: x0 + f.cx * kx, base: y0 + f.base * ky, tip: y0 + f.tip * ky, w: f.w * kx, lean: f.lean * kx });
  it.geo = { vw, vh, iconBottom: iy + S, unit: u,
    from: it.def.strokes.map(s => s.flame ? place(s.flame.icon, u, u, ix, iy) : s.icon.map(([x, y]) => [ix + x * u, iy + y * u])),
    to: it.def.strokes.map(s => s.flame ? place(s.flame.to, sc, sc, ox, oy) : s.to.map(([x, y]) => [ox + x * sc, oy + y * sc])) };
  if (it.burst) burstLayout(it, sc, ox, oy, ix + S / 2, iy + S / 2, u);
  if (it.card) return;                               // a card has no name over its picture: it is written under it
  it.tw = it.title.offsetWidth; it.th = it.title.offsetHeight;
  // where the name comes to rest: clear of the bottom nav, with room for the button that appears beside or under it
  it.section.classList.add('measure');
  const full = it.title.offsetHeight;
  it.section.classList.remove('measure');
  const dock = parseFloat(getComputedStyle(document.body).getPropertyValue('--dock-h')) || 0;
  it.restY = vh - full - Math.max(vh * .09, dock + 18);
  const text = it.section.nextElementSibling && it.section.nextElementSibling.querySelector('.prop-text');   // absent on a home's own page
  it.gutter = (text && parseFloat(getComputedStyle(text).paddingLeft)) || Math.max(16, Math.min(56, vw * .04));
}

// The change from icon to photo is not scrubbed by the scroll: it plays by the clock, in one go, once the screen
// has reached the top of the window, then waits. It resets when the page is scrolled back up past the home's start.
const PLAY_S = 3.2;       // seconds for the icon to become the photo
const HOLD_S = .35;       // a beat on the finished icon before it starts
const RESET_S = .5;       // seconds to run back to the icon
const RUSH_S = .7;        // seconds to finish if the page is scrolled on before the play has ended
function advance(it, dt) {
  const r = it.section.getBoundingClientRect(), vh = it.geo.vh;
  if (it.fixedQ != null) { it.q = it.fixedQ; return; }
  if (it.replay && r.top <= 1 && r.top > -vh) {      // sent here from the menu: start again from the icon
    it.replay = false; it.placed = true; it.armed = true; it.q = 0; it.wait = 0;
  }
  if (!it.placed) {                                  // first time on screen: take the state from where the page is
    it.placed = true;
    it.armed = r.top <= 1;
    if (r.top < -vh * .25) { it.q = 1; it.wait = HOLD_S; }      // arrived from below, by a link or a reload: already the photo
    else if (r.top > 24) { it.q = 0; it.wait = 0; }             // coming up from above: the icon, whatever it showed last time
  }
  // two thresholds, so resting exactly on the home's start cannot flicker between playing and resetting
  if (!it.armed && r.top <= 1) it.armed = true;
  else if (it.armed && r.top > 24) it.armed = false;
  if (it.armed) {
    it.wait += dt;
    const leaving = r.top < -(it.section.offsetHeight - vh) - 4;              // moving off past the start: finish quickly
    if (it.wait >= HOLD_S || leaving) it.q = Math.min(1, it.q + dt / (leaving ? RUSH_S : it.def.play || PLAY_S));
  } else {
    it.wait = 0;
    it.q = Math.max(0, it.q - dt / RESET_S);
  }
}

// enter: how far the screen has risen into view (0..1). q: progress of the icon-to-photo change (0..1), see advance().
function render(it, time) {
  const g = it.geo, W = it.win;
  const enter = it.card ? 1 : clamp(1 - it.section.getBoundingClientRect().top / g.vh), q = it.q;    // a card is drawn whole
  const draw = q > 0 ? 1 : smooth(.2, .95, enter), fade = 1 - smooth(W.fade[0], W.fade[1], q);
  const m = easeInOut(clamp((q - .06) / .42));       // one clock for every line: they all leave and all land together
  let fire = null;                                   // the tallest tongue, for the embers to rise from

  it.def.strokes.forEach((s, i) => {
    const a = g.from[i], b = g.to[i];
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
    p.style.strokeWidth = lerp(g.vw < 700 ? 2 : 2.6, 1.5, m) * (s.w || 1) + 'px';
    p.style.strokeLinejoin = s.flame ? 'miter' : 'round';                       // a flame keeps its point
    p.style.strokeDasharray = draw < 1 ? '1' : 'none';
    p.style.strokeDashoffset = 1 - smooth(0, .85, draw);                        // and they are all drawn together
    if (s.fill) {
      const base = s.fill === true ? .55 : s.fill;
      // flames and halos flicker like a lamp: three uneven waves, so it never looks like a pulse. In a card the icon
      // rests and flickers for as long as it is on screen, so there the flicker is stronger.
      const fl = Math.sin(time * 7.3 + i * 1.7) * .5 + Math.sin(time * 13.1 + i * 3.1) * .3 + Math.sin(time * 2.2 + i * 5.3) * .2;
      const glow = s.steady ? base : s.flame ? base * (1 + (it.card ? .4 : .25) * (it.card ? fl : Math.sin(time * 6.3 * s.flame.speed + s.flame.phase)))
        : it.card ? base * 1.8 * (1 + .55 * fl) : base * (1 + .3 * Math.sin(time * 2.6 + i));
      p.style.fillOpacity = draw < 1 ? 0 : Math.min(1, glow) * lerp(1, .6, m);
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
  if (it.burst) burstRender(it, q, time, draw);
  it.svg.style.opacity = fade;

  const show = smooth(W.photo[0], W.photo[1], q);   // the photo comes up only once the lines have landed
  it.photo.style.opacity = show;
  it.photo.style.transform = `scale(${lerp(1.07, 1, smooth(W.zoom[0], W.zoom[1], q))})`;   // it settles as it appears
  if (it.card) { it.section.classList.toggle('done', q >= 1); return; }
  it.stage.style.setProperty('--veil', smooth(W.veil[0], W.veil[1], q));

  const tt = smooth(W.title[0], W.title[1], q);     // the name moves from under the icon to the photo's corner
  const x = lerp(g.vw / 2 - it.tw / 2, it.gutter, tt), y = lerp(g.iconBottom + g.vh * .03, it.restY, tt);
  it.title.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  it.title.style.opacity = smooth(.3, .85, enter);
  it.section.classList.toggle('done', q >= 1);       // the change is over: the way in to the home's page appears
}

function staticPose(it) {                           // reduced motion: the photo with its name, nothing moving
  layout(it);
  it.photo.style.opacity = 1;
  if (!it.card) {
    it.stage.style.setProperty('--veil', 1);
    it.title.style.transform = `translate(${it.gutter}px, ${it.restY}px)`;
  }
  it.section.classList.add('done');
}

// ---------- the cards' clock (main page) ----------
// A card is asked for (`on`) while it is hovered, focused from the keyboard or, on a touch screen, scrolled past the line.
// It is in one of four phases:
//   rest  q = 0, the icon, alive while on screen (see needs()). Asked for -> up.
//   up    q rises at the home's own pace. It always finishes, asked for or not -> top.
//   top   q = 1, the photo. Nothing runs. Not asked for, and a quarter second since it arrived -> down (a timer, not frames).
//   down  q falls, the same frames backwards at twice the speed. Asked for again -> up from where it is; q = 0 -> rest.
// Not scrubbed: the scroll or the pointer only starts a run, the clock plays it. Its flames and the Beans disc move on the
// card's own time, which also runs while the card rests on its icon and is on screen, so the icon is always alive.
const UP = it => 1.55 / (it.def.play || PLAY_S);    // Heritage and Crater about 2.1 s, Beans about 2.8 s
const DOWN = it => 2 * UP(it);                      // about 1.0 s and 1.4 s
const LINGER = .25;                                 // seconds on the finished photo before a waiting reverse starts
function step(it, dt) {
  if (it.fixedQ != null) { it.q = it.fixedQ; return; }
  if (it.phase === 'up') { it.q = Math.min(1, it.q + dt * UP(it)); if (it.q >= 1) { it.phase = 'top'; it.topAt = performance.now(); later(it); } }
  else if (it.phase === 'down') { it.q = Math.max(0, it.q - dt * DOWN(it)); if (it.q <= 0) it.phase = 'rest'; }
}
// On the photo and no longer asked for: run back once it has rested LINGER there (at once if it has long since).
function later(it) {
  clearTimeout(it.linger); it.linger = 0;
  if (it.phase !== 'top' || it.on) return;
  const left = LINGER * 1000 - (performance.now() - it.topAt);
  if (left > 0) it.linger = setTimeout(() => later(it), left);
  else { it.phase = 'down'; wake(); }
}
// Something that asks for a card has changed: work out `on` again and move the phase on.
function ask(it) {
  if (it.fixedQ != null) return;
  it.on = it.hover || it.focus || it.crossed;
  if (!it.on) { later(it); return; }
  clearTimeout(it.linger); it.linger = 0;
  if (it.phase === 'rest' || it.phase === 'down') { it.phase = 'up'; wake(); }
}
// Straight to the icon (0) or the photo (1), without playing.
function settle(it, v) {
  if (it.fixedQ != null) return;
  clearTimeout(it.linger); it.linger = 0;
  it.q = v; it.phase = v ? 'top' : 'rest'; it.topAt = -1e9;     // (on the photo long enough already: it can run back at once)
  it.section.classList.toggle('live', v > 0); render(it, it.time);
}

// One loop for every item, running only while something needs a frame: a card going up or down, a card resting on its
// icon while it is on screen (its lanterns flicker, its fire burns, its beans turn), or a home page's film while it is on
// screen and has not been started (as it always has).
const needs = it => it.card ? it.fixedQ == null && (it.phase === 'up' || it.phase === 'down' || (it.phase === 'rest' && it.seen)) : it.on && !it.section.classList.contains('started');
let raf = 0, last = 0, lockOff = null, inFrame = false;
function wake() { if (!raf && !reduced) { if (!inFrame) last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0; inFrame = true;
  const dt = last ? Math.min(.25, (now - last) / 1000) : 0; last = now;
  const waiting = document.body.classList.contains('loading');                   // a home's own page: nothing starts under the loader
  let more = false;
  for (const it of items) {
    if (!needs(it)) continue;
    if (it.card) {
      it.time += dt; step(it, dt); render(it, it.time);
      it.section.classList.toggle('live', it.q > 0);
    } else { if (!waiting) advance(it, dt); render(it, now / 1000); }
    if (needs(it)) more = true;
  }
  // the films no longer hold the page once each has turned into its photo or been started
  if (lockOff && films.every(f => f.q >= 1 || f.section.classList.contains('started'))) { lockOff(); lockOff = null; }
  inFrame = false;
  if (more && !raf) raf = requestAnimationFrame(frame);       // (a card started from inside this frame has already asked)
}

// ---------- the cards: what starts them ----------
// A mouse: hovering the card asks for it. The keyboard: focus does the same. On a touch screen (`touch`): the scroll.
// What a pointer does is decided per event from its own type, so a mouse on a tablet still hovers; a tap anywhere on the
// card is a plain link.
const touch = params.has('touch') || matchMedia('(hover: none), (pointer: coarse)').matches;
function cardInput(it) {
  const card = it.section;
  card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { it.hover = true; ask(it); } });
  card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { it.hover = false; ask(it); } });
  card.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { it.focus = true; ask(it); } });
  card.addEventListener('focusout', e => { if (!card.contains(e.relatedTarget)) { it.focus = false; ask(it); } });
}

// Touch: the line is two thirds of the way down the screen (a third of it above the bottom edge). A card is past it once
// the top edge of its picture is more than 6 px above it, and back once that edge is more than 6 px below it, so a page
// resting on the line cannot flicker. The pictures' places on the page are measured from their offsets (not their boxes,
// so the rise into view does not count) and kept; the scroll only compares them with scrollY, with no layout read.
const HYST = 6;
let lineY = innerHeight * 2 / 3;
function measure() {
  lineY = innerHeight * 2 / 3;
  for (const it of cards) {
    let y = 0;
    for (let e = it.stage; e; e = e.offsetParent) y += e.offsetTop;
    it.top = y; it.h = it.stage.offsetHeight;
  }
}
// fresh: at start-up and after a re-measure every card is judged, not only those that changed sides.
// A card past the line whose picture is wholly above the screen is put straight on its photo (a reload low on the page,
// a link to ./#home-crater): nobody would see it play.
function crossing(fresh) {
  const sy = scrollY;
  for (const it of cards) {
    if (it.fixedQ != null) continue;
    const y = it.top - sy, was = it.crossed;
    if (y < lineY - HYST) it.crossed = true;
    else if (y > lineY + HYST) it.crossed = false;
    if (it.crossed === was && !fresh) continue;
    if (it.crossed && y + it.h <= 0 && it.phase !== 'top' && it.phase !== 'up') settle(it, 1);
    ask(it);
  }
}

// ?prop=name:progress freezes that home's change at that moment and jumps to it
const frozen = params.get('prop');
if (frozen) {
  const [name, at] = frozen.split(':'), it = items.find(i => i.section.dataset.prop === name);
  if (it) {
    it.fixedQ = it.q = clamp(parseFloat(at) || 0);
    if (!reduced) addEventListener('load', () => scrollTo({ top: Math.max(0, it.section.getBoundingClientRect().top + scrollY - (it.card ? 80 : 0)), behavior: 'instant' }));
  }
}

if (reduced) {
  items.forEach(staticPose);
  addEventListener('resize', () => items.forEach(staticPose));
} else {
  items.forEach(layout);
  const relayout = it => { layout(it); render(it, it.card ? it.time : performance.now() / 1000); };
  addEventListener('resize', () => films.forEach(layout));
  document.fonts && document.fonts.ready.then(() => films.forEach(layout));
  // a card is laid out again whenever its picture changes size (which a window resize also does)
  if (cards.length) {
    const ro = new ResizeObserver(es => es.forEach(e => { const it = cards.find(c => c.stage === e.target); if (it) relayout(it); }));
    cards.forEach(it => ro.observe(it.stage));
  }
  // films: only animate while on screen
  const io = new IntersectionObserver(es => es.forEach(e => {
    const it = films.find(i => i.section === e.target);
    it.on = e.isIntersecting;
    if (!it.on) {                                    // gone from the screen: settle, and judge afresh next time it shows
      const below = it.section.getBoundingClientRect().top > 0;                 // the home is further down the page
      it.q = below ? 0 : 1; it.wait = below ? 0 : HOLD_S; it.armed = !below; it.placed = false;
    }
    wake();
  }), { rootMargin: '20% 0px' });
  items.forEach(it => { if (!it.card) io.observe(it.section); render(it, 0); });

  cards.forEach(cardInput);
  // cards: the icon is alive only while the card is on screen
  if (cards.length) {
    const cio = new IntersectionObserver(es => es.forEach(e => { const it = cards.find(c => c.section === e.target); if (it) { it.seen = e.isIntersecting; wake(); } }));
    cards.forEach(it => cio.observe(it.section));
  }
  if (cards.length) addEventListener('resize', () => { lineY = innerHeight * 2 / 3; });     // (for __props.line in either mode)
  if (touch && cards.length) {
    // the scroll only compares; the places are measured again whenever the page's layout may have moved them
    const again = () => { measure(); crossing(true); };
    again();
    addEventListener('scroll', () => crossing(false), { passive: true });
    addEventListener('resize', again);
    addEventListener('load', again);
    new ResizeObserver(again).observe(document.body);
  }
  // back to this page from a home's page (the browser kept it as it was): nothing is hovered or focused any more, and on a
  // touch screen the line is judged again; every card is put straight where that leaves it, without playing
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    cards.forEach(it => { it.hover = it.focus = false; });
    if (touch) { measure(); cards.forEach(it => { it.crossed = false; }); crossing(true); }
    cards.forEach(it => { if (it.fixedQ == null) { it.on = it.crossed; settle(it, it.on ? 1 : 0); } });
  });

  // a home page's film holds the page on its start while its icon is turning into its photo (js/lock.js, loaded only there)
  if (films.length) import('./lock.js').then(({ addLock }) => {
    const off = addLock(() => {
      if (document.body.classList.contains('loading')) return null;
      for (const it of films) {
        if (!it.on || it.fixedQ != null || it.q >= 1 || it.section.classList.contains('started')) continue;
        const r = it.section.getBoundingClientRect(), span = it.section.offsetHeight - it.geo.vh;
        if ((it.armed || it.replay) && r.top <= 1 && r.top >= -span - 4) return r.top + scrollY;
      }
      return null;
    });
    if (typeof off === 'function') lockOff = off;
    wake();                                          // lets the loop drop the lock at once if every film is already done
  });
  wake();
}
// for checking from the console
window.__props = { get state() { return items.map(it => ({ name: it.section.dataset.prop, card: it.card, q: +it.q.toFixed(3), phase: it.card ? it.phase : undefined, armed: it.armed, on: it.on, live: raf !== 0 })); },
  get line() { return lineY; }, PLAY_S, touch };
