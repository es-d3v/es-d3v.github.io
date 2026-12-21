// Caffeine Villas — the coffee bean on the main page's hero (it runs by itself, on any screen).
//
// Every few seconds a big coffee bean is painted over the photo, and then taken away again. The bean is made of the
// photo that is NOT up (the night photo by day, the day photo by night), lying exactly on the photo underneath. The
// night photo is nearly black away from its lamps, so where it shows it is brightened (NIGHT_UP), enough to read as a
// photo.
//
//   where       The bean runs from edge to edge of the photo card, through its centre: a start point on one edge of
//               the card and an end point on the edge across from it, in opposite quarters (top left and bottom right,
//               or top right and bottom left), the card's centre half way between them. The line between them is the
//               bean's long axis, 20 to 70 degrees from level (never flat, never upright); the bean is about half as
//               wide as it is long, and may run off the card at its sides.
//   lines       Three of them, all from the start point to the end point, and all of one kind. The split down the bean:
//               an S-shaped ribbon through the card's centre, widest there and running out to a point at both ends.
//               And the outline's two arms, round the two sides of the bean: a narrow band, sharp along the bean's own
//               edge, and outside it a soft edge of the other photo that fades to nothing over a few px (there is no
//               outer line).
//   halves      The two areas between the split and the outline's arms. Each half has two lines of its own: its arm
//               of the outline, and its side of the split (the ribbon, from its middle line to the edge on that side).
//   draw        The two halves are made from opposite ends. Half A's two lines grow from the start point to the end
//               point, each at the same part of its length; half B's grow from the end point to the start point, and
//               set out a little later (DELAY_S), so they arrive that much later. A half fills with the other photo as
//               its lines are made: it is filled as far as they are drawn (a little behind their points, LEAD; right
//               up to them at the two ends), with a soft front. A line is always the photo that is NOT beside it:
//               ahead of its half's filling it is a line of the other photo on the photo that is up; where its half is
//               filled it is the photo that is up. So the split is a seam between the halves where both are filled,
//               and the outline a seam between a half and the soft edge. A line keeps its width as the filling passes
//               it; only the photo changes.
//   revert      Starts while the bean is still being drawn (REVERT_AT), with no hold: each half's lines are taken
//               away, and the half empties with them, the way they came, chasing their own drawing: A from the start
//               point to the end point, B (DELAY_S later) from the end point to the start point.
//   pause       0.9 to 1.5 s with nothing on screen and no frame loop, then the next bean, at another angle.
//
// It is its own canvas (.spot) inside the photo card, above the two photos and under the card's shade and the title.
// Nothing is made until the first bean is due: no canvas, no context. The frame loop runs only while a bean is on
// screen; the pause between two beans is a timer.
//
//   createSpotlight({ day, night, fit, allowed, nightUp, freeze, seed }) -> { sync(), layout(), state }
//     day, night     the two <img> elements: the pictures are taken from them, so nothing is requested twice
//                    (the canvas goes in their parent, after `night`)
//     fit()          -> { w, h, ox, oy, pw, ph }: the card's size and where the photo's pixels lie in it (CSS px)
//     allowed()      -> may a bean be on screen now? (the still hero, the night photo ready, no day/night change
//                       running). The page being hidden is looked after here.
//     nightUp()      -> is the night photo the one that is up? (read when a bean starts: it shows the other one)
//     freeze         0..1: one bean, frozen at that point of its run, drawn once, no timers (for checking). The run's
//                    parts lie at fixed points of 0..1 (PARTS below), whatever their lengths in seconds:
//                      0 .. .35    draw only, 0.7 s: A, then B from 0.25 s
//                      .35 .. 1    the rest, 1.45 s: A is taken away from .35 while it and B are still being drawn,
//                                  B from about .46 (.5: the most there is at once; 1: nothing)
//     seed           the frozen bean's random numbers (a whole number; the same seed is the same bean)
//   sync()           call when anything allowed() or nightUp() depends on has changed. A bean that is no longer
//                    allowed fades away quickly; the next one comes 1.5 s after it is allowed again.
//   layout()         call when the card has been laid out again
//   state            { mode: '2d' | 'off', phase, t, seed, next, running, shows: 'night' | 'day', from, to, quarters, ratio, halves }
//                    mode: 'off' until the canvas is made (or if it cannot be); phase: 'idle', one of the parts'
//                    names, or 'fade'; t: seconds into the run; next: ms until the next bean (null: none is due);
//                    running: is the frame loop on; from, to: the start and end points (card px, on the card's edges);
//                    quarters: theirs (0 top left, 1 top right, 2 bottom left, 3 bottom right); ratio: width / length;
//                    halves: [A, B], the part of each half's lines that is there now, as [from, to], each 0 (the start
//                    point) .. 1 (the end point)
//   placeBean(seed, w, h)   where a bean with that seed goes on a card of that size (also used for checking)
//
// One renderer, Canvas 2D. The three lines are sampled once for each bean into a few arrays; a frame makes a mask and
// draws the other photo "source-in", so it stays only where the mask is. The mask, for each half: the part of it that
// is filled, from the outer side of its arm's line to the split's edge on its side (so the split is never filled);
// its side of the split where that is ahead of the filling; its arm's line, laid over it with "xor" (so it is cut out
// of the filling, and is itself mask where there is no filling); then the soft edge outside the arm.
// (The night photo is taken from a brightened copy of the bean's box, made on a second canvas once for each bean.)

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => t * t * (3 - 2 * t);

const DRAW_S = 1.2;            // a half's lines are drawn in this time (and the half fills with them),
const REVERT_S = DRAW_S;       // and taken away in this (never less than DRAW_S, so the taking away cannot overtake the drawing)
const DELAY_S = .25;           // half B sets out this long after half A, both times
const REVERT_AT = .7;          // half A starts to be taken away this long after it set out: before the bean is complete
// The run's parts: name, seconds, and where the part starts on the 0..1 scale of `freeze` (?bean=).
// There is no hold: each half starts to go while the bean is still being drawn, and chases its own drawing.
const PARTS = [
  ['draw', REVERT_AT, 0],                       // half A from the start point, half B from the end point, DELAY_S later
  ['revert', DELAY_S + REVERT_S, .35],          // each half is taken away the way it came, B DELAY_S after A
];
const NP = PARTS.length;
const T0 = PARTS.map((p, i) => PARTS.slice(0, i).reduce((s, q) => s + q[1], 0));   // when each part starts, seconds
const TOTAL = T0[NP - 1] + PARTS[NP - 1][1];                                       // 2.15 s

const FIRST_MS = 1500;         // the first bean comes this long after it is first allowed (and after it is allowed again)
const PAUSE_MS = 900, PAUSE_VAR = 600;     // between two beans: 0.9 .. 1.5 s
const FADE_S = .25;            // a bean that is no longer allowed fades away in this time
const ANGLE = [20, 70];        // the bean's long axis: this many degrees from level (a random one, in a random quarter)
const RATIO = [.42, .55];      // the bean's width as a part of its length: a random one, but
const SIDE = .03;              // made narrower (not under RATIO[0]) where its widest points would come nearer the card's edges than this
const ROUND = .62;             // how full its sides are (the logo's beans: .55 would be an ellipse)
const FLAT = .9;               // one side is this much flatter than the other
const WAVE = .5;               // the split's S: how far its two bends pull to the sides, as a part of the bean's half width
const SPLIT_W = .024;          // the split's width at its middle, as a part of the bean's length
const SPLIT_P = .7;            // how soon it gets wide (sin(pi u) to this power: 1 a slim lens, less a fuller one)
const OUT_GAP = 6;             // the outline: a line this many px wide, outwards from the bean's edge (px on a 1280 px card; they grow with it),
const OUT_FADE = 8, OUT_STEPS = 5;         // and outside it the other photo, fading to nothing over this many more, in this many steps
const OUT_LAP = .5;            // (the soft edge starts this far inside the line's outer side, so no hairline is left between them)
const NIGHT_UP = [1, .7];      // the night photo is nearly black away from the lamps, so where it shows it is brightened: it is
                               // laid over itself with 'screen' once for each number here (its strength, 0..1). That lifts the dark
                               // parts most and never burns the lamps out. [] would show it as it is.
const LIFT_NIGHT = .03;        // and a very little flat light over it (more makes it foggy, not brighter)
const LEAD = .07, LEAD_IN = .15;           // the lines' points run this far (a part of their length) ahead of the halves' filling: from
                               // nothing at an end of the bean to all of it over LEAD_IN, so lines and filling start and end together
const FRONT = 12, FRONT_STEPS = 4;         // the filling's front is soft over this many px (the same scale), in this many steps
const TIP_S = .08, TIP_O = .02;            // a line being drawn or taken away runs out to a point over this part of its length (split, outline)
const NS = 96, NA = 144;       // points along the split, and along each arm of the outline
const MAX_PX = 2.6e6;          // most canvas pixels, whatever the screen (the photos are 1264 px wide: more would only cost time)

// Random numbers from a seed, the same every time.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where a bean goes on a card of w x h px: its start and end points (as parts of the card's width and height: each is
// on an edge of the card, and the card's centre is half way between them), their quarters (0 top left, 1 top right,
// 2 bottom left, 3 bottom right: always opposite ones), the bean's width as a part of its length, and which way its
// split bends.
export function placeBean(seed, w, h) {
  const r = rng(seed);
  const qa = Math.floor(r() * 4) % 4, qb = 3 - qa;
  const sx = qa & 1 ? 1 : -1, sy = qa >> 1 ? 1 : -1;
  // the axis: a line through the card's centre at a random angle; the start point is where it meets the card's edge
  const tan = Math.tan((ANGLE[0] + (ANGLE[1] - ANGLE[0]) * r()) * Math.PI / 180);
  const onSide = w * tan <= h;                          // it meets a left or right edge, or a top or bottom one
  const ax = onSide ? .5 + sx * .5 : .5 + sx * Math.min(.5, h / (2 * w * tan)), ay = onSide ? .5 + sy * Math.min(.5, w * tan / (2 * h)) : .5 + sy * .5;
  const bx = 1 - ax, by = 1 - ay;
  let ratio = RATIO[0] + (RATIO[1] - RATIO[0]) * r();
  const bend = r() < .5 ? -1 : 1;
  // the bean's two widest points lie half its width to each side of the centre, across the axis: keep them in the card
  const dx = (bx - ax) * w, dy = (by - ay) * h, room = .5 - SIDE;
  ratio = Math.max(RATIO[0], Math.min(ratio, room * w * 2 / Math.max(1e-6, Math.abs(dy)), room * h * 2 / Math.max(1e-6, Math.abs(dx))));
  return { ax, ay, bx, by, qa, qb, ratio, bend };
}

export function createSpotlight({ day, night, fit, allowed, nightUp, freeze = null, seed: fixedSeed = null }) {
  const frozen = freeze != null;
  let mode = 'off';            // '2d' once the canvas has been made; 'off' before, or if it cannot be
  let canvas = null, g = null, dead = false;
  let F = fit(), ratio = 1, K = 1;                      // the card, canvas px per CSS px, the lines' scale
  let active = false, raf = 0, last = 0, timer = 0, due = 0;
  let t = 0;                                            // seconds into the run
  let fading = false, fade = 1;                         // a bean that is being faded away, and its opacity
  let seed = 0, bean = null;                            // this bean's seed and place (placeBean)
  let inside = night;                                   // the photo the bean is made of: chosen when a bean starts
  let fromX = 0, fromY = 0, toX = 0, toY = 0;           // its start and end points, card px
  let fe = 0;                                           // the soft front's length, as a part of the lines' length
  let bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;               // the box that holds the whole bean, inside the card
  let dirty = false;                                    // something is on the canvas
  let lit = null, lg = null, litOn = false;             // the brightened night photo: a second canvas that holds the bean's box of it
  let pdA = -1, pdB = -1, prA = -1, prB = -1;           // what the last frame drew (a frame that would be the same is skipped)
  // The two halves now (0: A, with arms[0] and the split's + side; 1: B, with arms[1] and its - side): the part of
  // its lines that is there (P0 .. P1) and the part of it that is filled (F0 .. F1), each 0 (the start point) .. 1.
  const P0 = new Float64Array(2), P1 = new Float64Array(2), F0 = new Float64Array(2), F1 = new Float64Array(2);

  // The three lines, sampled, each from the start point to the end point: the split and the outline's two arms. For
  // every point: its place, a unit normal there (on the arms: the one that points out of the bean), and the line's
  // reach along that normal (the split: half its width there; the arms: 1, the reach is given when they are drawn).
  const line = (n, tip) => ({
    n, tip, max: 1, X: new Float32Array(n), Y: new Float32Array(n), NX: new Float32Array(n), NY: new Float32Array(n), HW: new Float32Array(n),
  });
  const split = line(NS, TIP_S), arms = [line(NA, TIP_O), line(NA, TIP_O)];

  // ---- the canvas, made on first use ----
  function size() {
    F = fit();
    K = clamp(F.w / 1280, .8, 1.6);
    if (!canvas) return;
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    ratio = Math.min(ratio, Math.sqrt(MAX_PX / Math.max(1, F.w * F.h)));
    const w = Math.max(1, Math.round(F.w * ratio)), h = Math.max(1, Math.round(F.h * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; dirty = false; pdA = -1; }
  }
  function ensure() {
    if (canvas || dead) return !dead;
    canvas = document.createElement('canvas');
    canvas.className = 'spot'; canvas.setAttribute('aria-hidden', 'true');
    g = canvas.getContext('2d');
    if (!g) { canvas = null; dead = true; return false; }
    night.after(canvas);
    mode = '2d';
    size();
    return true;
  }

  // ---- the bean's lines, worked out once for each bean (and again when the card is laid out) ----
  // The bean's own frame: x along its long axis (-a at the start point, a at the end point), y across it; its middle
  // is the card's centre.
  function build() {
    fromX = bean.ax * F.w; fromY = bean.ay * F.h; toX = bean.bx * F.w; toY = bean.by * F.h;
    const len = Math.max(1, Math.hypot(toX - fromX, toY - fromY)), a = len / 2, b = a * bean.ratio;
    const mx = (fromX + toX) / 2, my = (fromY + toY) / 2;
    const ex = (toX - fromX) / len, ey = (toY - fromY) / len, fx = -ey, fy = ex;
    // one point of a line: the place (x, y) and the direction (dx, dy) in the bean's frame, its reach along the normal
    // (out: the normal is turned to point away from the bean's middle)
    const put = (l, i, x, y, dx, dy, hw, out) => {
      const d = Math.hypot(dx, dy) || 1;
      let nx = -dy / d, ny = dx / d;
      if (out && nx * x + ny * y < 0) { nx = -nx; ny = -ny; }
      l.X[i] = mx + x * ex + y * fx; l.Y[i] = my + x * ey + y * fy;
      l.NX[i] = nx * ex + ny * fx; l.NY[i] = nx * ey + ny * fy;
      l.HW[i] = hw;
    };
    // a cubic curve and its direction, one coordinate at a time
    const cub = (p0, p1, p2, p3, u) => { const v = 1 - u; return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3; };
    const dcub = (p0, p1, p2, p3, u) => { const v = 1 - u; return 3 * v * v * (p1 - p0) + 6 * v * u * (p2 - p1) + 3 * u * u * (p3 - p2); };
    // the split: an S from tip to tip through the middle, widest there, a point at both ends
    const c = WAVE * b * bean.bend, wmax = SPLIT_W * len / 2;
    for (let i = 0; i < NS; i++) {
      const u = i / (NS - 1);
      put(split, i, cub(-a, -.4 * a, .4 * a, a, u), cub(0, -c, c, 0, u), dcub(-a, -.4 * a, .4 * a, a, u), dcub(0, -c, c, 0, u),
        wmax * Math.pow(Math.max(0, Math.sin(Math.PI * u)), SPLIT_P), false);
    }
    split.max = wmax;
    // the outline's arms: each is two quarter curves, from the start point over one side to the end point
    for (let k = 0; k < 2; k++) {
      const l = arms[k], bs = (k ? -FLAT : 1) * b;
      for (let i = 0; i < NA; i++) {
        const v = i / (NA - 1) * 2, u = v < 1 ? v : v - 1;
        if (v < 1) put(l, i, cub(-a, -a, -ROUND * a, 0, u), cub(0, ROUND * bs, bs, bs, u), dcub(-a, -a, -ROUND * a, 0, u), dcub(0, ROUND * bs, bs, bs, u), 1, true);
        else put(l, i, cub(0, ROUND * a, a, a, u), cub(bs, bs, ROUND * bs, 0, u), dcub(0, ROUND * a, a, a, u), dcub(bs, bs, ROUND * bs, 0, u), 1, true);
      }
    }
    // the box that holds it all, inside the card
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const l of arms) {
      for (let i = 0; i < NA; i++) {
        if (l.X[i] < x0) x0 = l.X[i]; if (l.X[i] > x1) x1 = l.X[i];
        if (l.Y[i] < y0) y0 = l.Y[i]; if (l.Y[i] > y1) y1 = l.Y[i];
      }
    }
    const pad = (OUT_GAP + OUT_FADE) * K + 3;
    fe = FRONT * K / len;
    if (dirty) clear();                                 // (the old box, before it is forgotten)
    bx0 = Math.max(0, Math.floor(x0 - pad)); by0 = Math.max(0, Math.floor(y0 - pad));
    bx1 = Math.min(F.w, Math.ceil(x1 + pad)); by1 = Math.min(F.h, Math.ceil(y1 + pad));
    pdA = -1;
    light();
  }
  // The night photo's part under the bean's box, brightened (NIGHT_UP), kept on a canvas of its own in canvas px.
  // Made here, once for each bean, so a frame only copies from it.
  function light() {
    litOn = false;
    if (inside !== night || !NIGHT_UP.length || bx1 <= bx0 || by1 <= by0) return;
    if (!lit) { lit = document.createElement('canvas'); lg = lit.getContext('2d'); if (!lg) { lit = null; return; } }
    const w = (bx1 - bx0) * ratio, h = (by1 - by0) * ratio;
    if (lit.width < w || lit.height < h) { lit.width = Math.max(lit.width, Math.ceil(w)); lit.height = Math.max(lit.height, Math.ceil(h)); }
    const sx = night.naturalWidth / F.pw, sy = night.naturalHeight / F.ph;
    lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1;
    for (let i = 0; i <= NIGHT_UP.length; i++) {
      lg.drawImage(night, (bx0 - F.ox) * sx, (by0 - F.oy) * sy, (bx1 - bx0) * sx, (by1 - by0) * sy, 0, 0, w, h);
      if (i < NIGHT_UP.length) { lg.globalCompositeOperation = 'screen'; lg.globalAlpha = NIGHT_UP[i]; }
    }
    litOn = true;
  }

  // ---- drawing ----
  // The line in use, the part of it that goes into the path (u0 .. u1, each 0..1 along it), and where it runs out to a
  // point (c0 from the start, c1 towards the end; 0 and 1: nowhere but at its own ends).
  let L = split, u0 = 0, u1 = 1, c0 = 0, c1 = 1, qx = 0, qy = 0;
  // The point at `s` along the line in use (an index into its arrays, with a fraction), moved along the normal there
  // by `o` times the line's reach -> qx, qy.
  function at(s, o) {
    const m = L.n - 1;
    let i = s | 0; if (i > m - 1) i = m - 1;
    const f = s - i, u = s / m;
    let w = L.HW[i] + (L.HW[i + 1] - L.HW[i]) * f;
    if (c1 < 1) w = Math.min(w, L.max * (c1 - u) / L.tip);
    if (c0 > 0) w = Math.min(w, L.max * (u - c0) / L.tip);
    w = w > 0 ? w * o : 0;
    qx = L.X[i] + (L.X[i + 1] - L.X[i]) * f + (L.NX[i] + (L.NX[i + 1] - L.NX[i]) * f) * w;
    qy = L.Y[i] + (L.Y[i + 1] - L.Y[i]) * f + (L.NY[i] + (L.NY[i + 1] - L.NY[i]) * f) * w;
  }
  // One side of that part of the line in use (the one `o` reaches away), added to the path: forwards (dir 1) or
  // backwards (-1).
  function side(o, dir, move) {
    const m = L.n - 1, s0 = u0 * m, s1 = u1 * m, i0 = Math.floor(s0) + 1, i1 = Math.ceil(s1) - 1;
    at(dir > 0 ? s0 : s1, o);
    if (move) g.moveTo(qx, qy); else g.lineTo(qx, qy);
    if (dir > 0) for (let i = i0; i <= i1; i++) { at(i, o); g.lineTo(qx, qy); }
    else for (let i = i1; i >= i0; i--) { at(i, o); g.lineTo(qx, qy); }
    at(dir > 0 ? s1 : s0, o); g.lineTo(qx, qy);
  }
  // Half k's filled part (F0 .. F1; its lines are there from P0 to P1): from the outer side of its arm's line to the
  // split's edge on its side, closed at both ends by the straight lines between the two. (The arm's line is cut out
  // of it afterwards; the split is left out of it.) An end that is not the bean's own is soft: the part is laid a
  // little longer and fainter first.
  function filling(k) {
    const f0 = F0[k], f1 = F1[k];
    if (f1 <= f0) return;
    const n = f0 > 0 || f1 < 1 ? FRONT_STEPS : 0, o = OUT_GAP * K;
    c0 = P0[k]; c1 = P1[k];                             // (its lines run out to a point where they end: so does this)
    for (let j = 0; j <= n; j++) {                      // from the longest and faintest to the solid one
      const e = n ? fe * (n - j) / n : 0;
      u0 = f0 > 0 ? Math.max(0, f0 - e) : 0; u1 = f1 < 1 ? Math.min(1, f1 + e) : 1;
      g.globalAlpha = 1 / (n + 1 - j);
      g.beginPath();
      L = arms[k]; side(o, 1, true);
      L = split; side(k ? -1 : 1, -1, false);
      g.closePath(); g.fill();
    }
  }
  // Half k's side of the split where it is ahead of the half's filling (from a to b, towards b if `up`): from the
  // split's middle line to its edge on that side. Laid with "lighter", in as many steps as the filling's soft front
  // and each as much fainter, so the two add up to a whole line all the way; and where both halves' sides are ahead of
  // their fillings they add up to a whole line across the middle.
  function ahead(k, a, b, up) {
    if (b <= a) return;
    const soft = F1[k] > F0[k], n = soft ? FRONT_STEPS : 0;
    g.globalAlpha = 1 / (n + 1);
    for (let j = 0; j <= n; j++) {
      const e = n ? fe * (n - j) / n : 0;
      u0 = up ? Math.min(b, a + e) : a; u1 = up ? b : Math.max(a, b - e);
      if (u1 <= u0) continue;
      g.beginPath(); side(k ? -1 : 1, 1, true); side(0, -1, false); g.closePath(); g.fill();
    }
  }
  // The lines that are there, each running out to a point at an end that is not the bean's own. The split's two
  // sides, ahead of their fillings. The arms' lines, laid with "xor": where the half is filled they are cut out of it,
  // where it is not they are mask themselves. Then, under all that, the soft edge outside the arms' lines: weaker step
  // by step outwards.
  function lines() {
    const o = OUT_GAP * K;
    g.globalCompositeOperation = 'lighter';
    L = split;
    for (let k = 0; k < 2; k++) {
      if (P1[k] <= P0[k]) continue;
      c0 = P0[k]; c1 = P1[k];
      if (F1[k] <= F0[k]) ahead(k, P0[k], P1[k], true);
      else { ahead(k, P0[k], F0[k], false); ahead(k, F1[k], P1[k], true); }
    }
    g.globalCompositeOperation = 'xor'; g.globalAlpha = 1;
    for (let k = 0; k < 2; k++) {
      if (P1[k] <= P0[k]) continue;
      L = arms[k]; u0 = c0 = P0[k]; u1 = c1 = P1[k];
      g.beginPath(); side(0, 1, true); side(o, -1, false); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'destination-over';
    for (let k = 0; k < 2; k++) {
      if (P1[k] <= P0[k]) continue;
      L = arms[k]; u0 = c0 = P0[k]; u1 = c1 = P1[k];
      for (let j = 1; j <= OUT_STEPS; j++) {            // from the widest and faintest inwards
        g.globalAlpha = 1 / (OUT_STEPS + 2 - j);
        g.beginPath(); side(o - OUT_LAP, 1, true); side(o + OUT_FADE * K * (OUT_STEPS + 1 - j) / OUT_STEPS, -1, false); g.closePath(); g.fill();
      }
    }
  }
  // How far behind a line's point at p the filling is.
  const lead = p => LEAD * Math.min(1, p / LEAD_IN, (1 - p) / LEAD_IN);
  function clear() {
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, F.w, F.h);
    dirty = false;
  }
  const gone = (from, len) => ease(clamp((t - from) / len));   // how far something that started at `from` and takes `len` s has gone, 0 .. 1, eased
  function draw() {
    if (!canvas || !bean) return;
    // where the run is: how far each half's lines have been drawn (d) and taken away again (r), along its own way
    const dA = gone(0, DRAW_S), dB = gone(DELAY_S, DRAW_S), rA = gone(T0[1], REVERT_S), rB = gone(T0[1] + DELAY_S, REVERT_S);
    if (dA === pdA && dB === pdB && rA === prA && rB === prB) return;
    pdA = dA; pdB = dB; prA = rA; prB = rB;
    // A runs from the start point to the end point, B from the end point to the start point
    P0[0] = rA; P1[0] = dA; F0[0] = rA + lead(rA); F1[0] = dA - lead(dA);
    P0[1] = 1 - dB; P1[1] = 1 - rB; F0[1] = 1 - dB + lead(dB); F1[1] = 1 - rB - lead(rB);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (dirty) g.clearRect(bx0, by0, bx1 - bx0, by1 - by0);
    dirty = false;
    if ((dA <= rA && dB <= rB) || bx1 <= bx0 || by1 <= by0) return;
    dirty = true;
    g.fillStyle = '#fff';
    filling(0); filling(1);
    lines();
    // the other photo, kept only where that mask is: that part of it, drawn where it lies under the card
    const sx = inside.naturalWidth / F.pw, sy = inside.naturalHeight / F.ph;
    g.save();
    g.beginPath(); g.rect(bx0, by0, bx1 - bx0, by1 - by0); g.clip();   // (so that only the box is composited)
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-in';
    if (litOn) g.drawImage(lit, 0, 0, (bx1 - bx0) * ratio, (by1 - by0) * ratio, bx0, by0, bx1 - bx0, by1 - by0);
    else g.drawImage(inside, (bx0 - F.ox) * sx, (by0 - F.oy) * sy, (bx1 - bx0) * sx, (by1 - by0) * sy, bx0, by0, bx1 - bx0, by1 - by0);
    if (inside === night && LIFT_NIGHT > 0) {
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = LIFT_NIGHT; g.fillStyle = '#fff';
      g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    }
    g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  // ---- one bean ----
  function place(sd) {
    seed = sd >>> 0;
    bean = placeBean(seed, F.w, F.h);
    inside = nightUp() ? day : night;
    build();
  }
  function end() {
    active = false; fading = false; fade = 1;
    cancelAnimationFrame(raf); raf = 0;
    if (canvas) { if (dirty) clear(); canvas.style.opacity = ''; }
  }
  // The loop: runs only while a bean is on screen. The clock starts with the first frame.
  function frame(now) {
    const dt = last ? Math.min(.05, Math.max(0, (now - last) / 1000)) : 0; last = now;
    if (fading) {
      fade -= dt / FADE_S;
      if (fade <= 0) { end(); if (ok()) schedule(FIRST_MS); return; }
      canvas.style.opacity = fade.toFixed(3);
    } else {
      t += dt;
      if (t >= TOTAL) { end(); if (ok()) schedule(PAUSE_MS + PAUSE_VAR * Math.random()); return; }
      draw();
    }
    raf = requestAnimationFrame(frame);
  }
  const ok = () => allowed() && !document.hidden;
  function begin() {
    timer = 0;
    if (active || !ok() || !ensure()) return;           // (not allowed any more: sync() will ask again)
    place(Math.random() * 4294967296);
    t = 0; last = 0; active = true; fading = false; fade = 1;
    raf = requestAnimationFrame(frame);
  }
  function schedule(ms) {
    clearTimeout(timer);
    due = performance.now() + ms;
    timer = setTimeout(begin, ms);
  }
  function unschedule() { clearTimeout(timer); timer = 0; }

  // ---- the frozen bean (?bean=): the same bean every time, drawn once, whenever it may show ----
  function drawFrozen() {
    if (!allowed()) { if (canvas && dirty) clear(); pdA = -1; return; }
    if (!ensure()) return;
    place(fixedSeed == null ? 7 : fixedSeed);
    let i = NP - 1;
    while (i > 0 && freeze < PARTS[i][2]) i--;
    const p0 = PARTS[i][2], p1 = i < NP - 1 ? PARTS[i + 1][2] : 1;
    t = T0[i] + clamp((freeze - p0) / (p1 - p0)) * PARTS[i][1];
    active = true;
    draw();
  }

  function phase() {
    if (!active) return 'idle';
    if (fading) return 'fade';
    let i = NP - 1;
    while (i > 0 && t < T0[i]) i--;
    return PARTS[i][0];
  }

  if (!frozen) {
    // A hidden page: the bean goes at once and nothing is left waiting; it comes back with the page.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { unschedule(); end(); } else sync();
    });
  }
  function sync() {
    if (frozen) return drawFrozen();
    if (!ok()) { unschedule(); if (active) fading = true; return; }
    if (!active && !timer) schedule(FIRST_MS);          // (a bean that is fading away asks for the next one itself)
  }

  size();
  return {
    sync,
    layout() {
      size();
      if (frozen) drawFrozen(); else if (active && canvas) { build(); draw(); }
    },
    get state() {
      return {
        mode, phase: phase(), t: active ? t : 0, seed, next: timer ? Math.max(0, Math.round(due - performance.now())) : null,
        running: !!raf, shows: inside === day ? 'day' : 'night',
        from: [fromX, fromY], to: [toX, toY], quarters: bean ? [bean.qa, bean.qb] : null, ratio: bean ? bean.ratio : null,
        halves: [[P0[0], P1[0]], [P0[1], P1[1]]],
      };
    },
  };
}
