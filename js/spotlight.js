// Caffeine Villas — the pointer's blob on the main page's hero (desktop, mouse only).
//
// Where the mouse is, the photo that is NOT up shows through: the night photo by day, the day photo by night. The
// window is a soft blob with a liquid edge. Its head follows the pointer with a little lag and leaves a trail that
// tapers away behind it; head and trail melt into one body. The faster the pointer, the larger the head, the further
// it reaches forward (a "nose" ahead of it, in the direction of travel) and the longer the trail. When the pointer
// rests, the blob waits a moment, then shrinks slowly on to the pointer until nothing is left; any movement grows it
// back.
//
// It is its own canvas (.spot) inside the photo card, above the two photos and under the card's shade and the title.
// Nothing is made until the pointer first moves over the hero: no canvas, no WebGL context, no textures. It draws
// only while there is a blob to draw: once it has shrunk away under a still pointer the frame loop stops.
//
//   createSpotlight({ stage, card, day, night, fit, allowed, nightUp, freeze, webgl }) -> { sync(), layout(), state }
//     stage, card    the hero's stage (pointer events) and the photo card (the canvas goes in it, after `night`)
//     day, night     the two <img> elements: the pictures are taken from them, so nothing is requested twice
//     fit()          -> { w, h, ox, oy, pw, ph }: the card's size and where the photo's pixels lie in it (CSS px)
//     allowed()      -> may the blob show now? (the still hero, the night photo ready, no day/night change running)
//     nightUp()      -> is the night photo the one that is up? (read when the blob opens: a blob that is closing
//                       keeps its photo, so a day and night change does not swap it in mid-air)
//     freeze         [x, y] as fractions of the photo card: the blob frozen there, drawn once, no listeners (for checking)
//     webgl          false forces the Canvas 2D renderer (for checking)
//   sync()           call when anything allowed() or nightUp() depends on has changed
//   layout()         call when the card has been laid out again
//   state            { mode: 'webgl' | '2d' | 'off', on, running, x, y, r, n, shows: 'night' | 'day', live, still, speed }
//                    r: the head's radius as drawn; live: 1 open .. 0 shrunk away; still: seconds since the pointer
//                    last moved; speed: 0 .. 1
//
// Two renderers. WebGL: the blob is the smooth union of up to eleven circles (the head, its nose and nine trail
// samples), with a slow ripple along its rim, drawn in one call on the box that holds it. Canvas 2D (no WebGL, or the context was
// lost): the same circles as a plain clipping path. Neither: nothing happens.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const ease = t => t * t * (3 - 2 * t);

const NT = 9, TS = 5;          // trail samples, and the numbers kept for each: x, y, age, radius, lifetime
const MAX = NT + 2;            // circles: the head, its nose and the trail
const LAG_S = .09;             // the head closes the gap to the pointer with this time constant
const GROW_S = .25;            // the head opens in this time when the pointer arrives
const SHUT_S = .2;             // and closes in this time when it leaves
const TRAIL_S = .7;            // a trail sample lives this long when the pointer is slow,
const TRAIL_FAST = .45;        // and this long when it is fast (they are dropped further apart then, so the trail is longer)
const STILL_S = .6;            // the pointer has rested this long: the blob starts to shrink
const FADE_S = 1.8;            // and takes this long to shrink away (eased)
const BACK_S = .35;            // any movement grows it back in this time (from nothing)
const SPEED_R = 22;            // "fast" is this many head radii a second
const SPEED_S = .14;           // the speed is smoothed with this time constant
const FAST_GROW = .18;         // at full speed the head is this much larger
const NOSE_REACH = .75;        // and its nose reaches this far ahead (in head radii),
const NOSE_R = .85;            // with this radius (in head radii); both are 0 at rest
const MAX_PX = 4.2e6;          // most canvas pixels, whatever the screen
// The night photo is nearly black away from the lamps, so in the blob by day most of it reads as a dark window.
// It can be relit there: each colour c becomes 1 - (1 - c)^NIGHT_LIFT (the photo "screened" over itself), which opens
// the shadows. 1 shows the photo as it is; whole numbers only. Tried at 2 and 3: the leaves warm up but the roof
// stays black and the veranda starts to glare, so it is left at 1. The hero's own night photo is never touched.
const NIGHT_LIFT = 1;

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
// Everything is worked out in the card's CSS px, y downwards, so the photo inside the blob lies exactly on the photo
// outside it.
const FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform float uRatio, uH, uR0, uS, uT, uLift;   // canvas px per CSS px, canvas height in px, the head's full radius, its radius now (with a floor), the time, the relighting
uniform vec4 uFit;                   // where the photo lies in the card: x, y, width, height
uniform vec3 uP[${MAX}];             // the circles: x, y, radius (0: not in use)
void main() {
  vec2 px = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uRatio;
  // the rim ripples: the blob is measured from a point pushed a little to and fro (less as the blob shrinks, so
  // that a small blob is still a blob)
  vec2 q = px + .09 * uS * vec2(sin(px.y / uR0 * 2.6 + uT * 1.7), cos(px.x / uR0 * 2.3 + uT * 1.3));
  // distance to the nearest circle's edge, with a smooth minimum so that neighbours neck into one body
  float d = 1e5, k = .35 * uS;
  for (int i = 0; i < ${MAX}; i++) {
    if (uP[i].z <= 0.) continue;
    float di = length(q - uP[i].xy) - uP[i].z, h = clamp(.5 + .5 * (d - di) / k, 0., 1.);
    d = mix(d, di, h) - k * h * (1. - h);
  }
  float a = 1. - smoothstep(-.75, .75, d);
  vec2 uv = (px - uFit.xy) / uFit.zw;
  vec3 c = texture2D(uTex, vec2(uv.x, 1. - uv.y)).rgb;
  gl_FragColor = vec4(1. - pow(1. - c, vec3(uLift)), 1.) * a;      // premultiplied
}`;

export function createSpotlight({ stage, card, day, night, fit, allowed, nightUp, freeze = null, webgl = true }) {
  let mode = 'off';            // which renderer draws; 'off' until one has been made, or if none can be
  let canvas = null, gl = null, g2 = null, U = null, texDay = null, texNight = null, dead = false;
  let F = fit(), R0 = 0, ratio = 1;
  let rect = null;             // the card's box on screen, measured when the pointer comes in
  let on = false, raf = 0, last = 0, time = 0;
  let tx = 0, ty = 0, hx = 0, hy = 0, amt = 0;          // the pointer, the head, and how far open the head is (0..1)
  let lx = 0, ly = 0;                                   // where the newest trail sample was dropped
  let nTrail = 0;
  let live = 1, still = 0;                              // 1 open .. 0 shrunk away under a resting pointer; seconds since the pointer last moved
  let cx = NaN, cy = NaN;                               // the pointer's last place on screen (to tell a real move)
  let sp = 0, dx = 0, dy = 0;                           // the head's speed, 0..1 (smoothed), and the way it is going
  let headR = 0;                                        // the head's radius as drawn
  let inside = night;                                   // the photo in the blob: chosen as the blob opens and kept until it has closed
  const trail = new Float32Array(NT * TS);              // x, y, age, radius, lifetime for each sample, newest first
  const P = new Float32Array(MAX * 3);                  // what is drawn: x, y, radius for each circle
  let nP = 0;

  // ---- the canvas and its renderer, made on first use ----
  function size() {
    F = fit();
    R0 = clamp(.055 * F.w, 56, 110);
    if (!canvas) return;
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    ratio = Math.min(ratio, Math.sqrt(MAX_PX / Math.max(1, F.w * F.h)));
    const w = Math.max(1, Math.round(F.w * ratio)), h = Math.max(1, Math.round(F.h * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (gl) gl.viewport(0, 0, w, h);
  }
  function newCanvas() {
    const c = document.createElement('canvas');
    c.className = 'spot'; c.setAttribute('aria-hidden', 'true');
    if (freeze) c.style.display = 'block';              // the frozen blob shows whatever the pointer is
    if (canvas) canvas.replaceWith(c); else night.after(c);
    canvas = c;
  }
  function texture(img) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return t;
  }
  function startGL() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG), prog = gl.createProgram();
    if (!vs || !fs) return false;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);   // one strip over the whole canvas
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    U = {};
    for (const name of ['uTex', 'uRatio', 'uH', 'uR0', 'uS', 'uT', 'uLift', 'uFit', 'uP']) U[name] = gl.getUniformLocation(prog, name);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    texDay = texture(day); texNight = texture(night);
    gl.uniform1i(U.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    if (gl.getError() !== gl.NO_ERROR) return false;
    // The context can be taken away (the GPU process restarting, too many contexts): the 2D renderer takes over for good.
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; start2D(); if (on || freeze) draw(); });
    return true;
  }
  function start2D() {
    newCanvas();                                        // a canvas that has had a WebGL context cannot give a 2D one
    gl = null; g2 = canvas.getContext('2d');
    mode = g2 ? '2d' : 'off'; dead = !g2;
    if (dead) { canvas.remove(); canvas = null; }
    size();
  }
  function ensure() {
    if (canvas || dead) return !dead;
    newCanvas();
    let ok = false;
    if (webgl) { try { ok = startGL(); } catch (e) { ok = false; } }
    if (ok) { mode = 'webgl'; size(); } else start2D();
    return !dead;
  }

  // ---- drawing ----
  // The circles to draw, into P: the head first, then its nose, then the trail. Everything is scaled by `open`
  // (how far the blob has shrunk under a resting pointer), so nothing is left behind when it goes.
  function collect() {
    nP = 0;
    const open = ease(live);
    const r = headR = R0 * easeOut(amt) * open * (1 + FAST_GROW * sp);
    if (r > .01) {
      P[0] = hx; P[1] = hy; P[2] = r; nP = 1;
      const d = Math.hypot(dx, dy), e = Math.sqrt(sp);
      if (sp > .001 && d > .001) {                      // the nose: nothing at rest, a second lobe ahead of the head at speed
        P[3] = hx + dx / d * NOSE_REACH * r * sp; P[4] = hy + dy / d * NOSE_REACH * r * sp; P[5] = NOSE_R * r * e; nP = 2;
      }
    }
    for (let i = 0; i < nTrail && nP < MAX; i++) {
      const life = 1 - trail[i * TS + 2] / trail[i * TS + 4];
      if (life <= 0) continue;
      const tr = trail[i * TS + 3] * Math.pow(life, 1.5) * open;      // it tapers: the older, the smaller
      if (tr <= .01) continue;
      P[nP * 3] = trail[i * TS]; P[nP * 3 + 1] = trail[i * TS + 1]; P[nP * 3 + 2] = tr;
      nP++;
    }
    for (let i = nP * 3; i < MAX * 3; i++) P[i] = 0;
  }
  function draw() {
    if (!canvas) return;
    collect();
    const img = inside;
    if (gl) {
      gl.disable(gl.SCISSOR_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!nP) return;
      // only the box that holds the blob is drawn
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < nP; i++) {
        const pad = P[i * 3 + 2] + .45 * R0 + 2;
        x0 = Math.min(x0, P[i * 3] - pad); x1 = Math.max(x1, P[i * 3] + pad);
        y0 = Math.min(y0, P[i * 3 + 1] - pad); y1 = Math.max(y1, P[i * 3 + 1] + pad);
      }
      const W = canvas.width, H = canvas.height;
      const sx = clamp(Math.floor(x0 * ratio), 0, W), sy = clamp(Math.floor(H - y1 * ratio), 0, H);
      const sw = clamp(Math.ceil(x1 * ratio), 0, W) - sx, sh = clamp(Math.ceil(H - y0 * ratio), 0, H) - sy;
      if (sw <= 0 || sh <= 0) return;
      gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, sw, sh);
      gl.bindTexture(gl.TEXTURE_2D, img === day ? texDay : texNight);
      gl.uniform1f(U.uRatio, ratio); gl.uniform1f(U.uH, H); gl.uniform1f(U.uR0, R0); gl.uniform1f(U.uT, time);
      gl.uniform1f(U.uS, R0 * clamp(headR / R0, .15, 1));
      gl.uniform1f(U.uLift, img === night ? NIGHT_LIFT : 1);
      gl.uniform4f(U.uFit, F.ox, F.oy, F.pw, F.ph);
      gl.uniform3fv(U.uP, P);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (g2) {
      g2.setTransform(ratio, 0, 0, ratio, 0, 0);
      g2.clearRect(0, 0, F.w, F.h);
      if (!nP) return;
      g2.save();
      g2.beginPath();
      for (let i = 0; i < nP; i++) { g2.moveTo(P[i * 3] + P[i * 3 + 2], P[i * 3 + 1]); g2.arc(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, 6.2832); }
      g2.clip();
      g2.drawImage(img, F.ox, F.oy, F.pw, F.ph);
      if (img === night) {                              // the same relighting as the shader's
        g2.globalCompositeOperation = 'screen';
        for (let i = 1; i < NIGHT_LIFT; i++) g2.drawImage(img, F.ox, F.oy, F.pw, F.ph);
      }
      g2.restore();
    }
  }

  // ---- the loop: runs only while there is a blob ----
  function frame(now) {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    time += dt;
    // the head opens or closes, and closes the gap to the pointer
    amt = on ? Math.min(1, amt + dt / GROW_S) : Math.max(0, amt - dt / SHUT_S);
    if (on) {
      // a resting pointer: after STILL_S the blob shrinks on to it; a move (which sets `still` back to 0) grows it back
      still += dt;
      live = still >= STILL_S ? Math.max(0, live - dt / FADE_S) : Math.min(1, live + dt / BACK_S);
      const f = 1 - Math.exp(-dt / LAG_S), px = hx, py = hy;
      hx += (tx - hx) * f; hy += (ty - hy) * f;
      // how fast the head is going, and which way (both smoothed, so the blob swells and leans without a jerk)
      if (dt > 0) {
        const vx = (hx - px) / dt, vy = (hy - py) / dt, v = Math.hypot(vx, vy), g = 1 - Math.exp(-dt / SPEED_S);
        sp += (clamp(v / (SPEED_R * R0)) - sp) * g;
        if (sp < .0005) sp = 0;
        if (v > 1) { dx += (vx / v - dx) * g; dy += (vy / v - dy) * g; }
      }
      if (Math.hypot(hx - lx, hy - ly) >= (.3 + .35 * sp) * R0) {   // far enough from the last sample: drop a new one here
        trail.copyWithin(TS, 0, (NT - 1) * TS);
        trail[0] = lx = hx; trail[1] = ly = hy; trail[2] = 0;
        trail[3] = .9 * R0 * (1 + FAST_GROW * sp); trail[4] = TRAIL_S + (TRAIL_FAST - TRAIL_S) * sp;
        nTrail = Math.min(NT, nTrail + 1);
      }
    }
    // the trail ages; a sample that has lived its time is dropped from the end (the oldest are there)
    for (let i = 0; i < nTrail; i++) trail[i * TS + 2] += dt;
    while (nTrail && trail[(nTrail - 1) * TS + 2] >= trail[(nTrail - 1) * TS + 4]) nTrail--;
    draw();
    // on: until it has shrunk away under a resting pointer (then the next move wakes it); off: until it has closed
    const moving = on ? (live > 0 || still < STILL_S) : amt > 0;
    raf = moving ? requestAnimationFrame(frame) : 0;
  }
  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  // The blob closes: the trail goes at once, the head shrinks away. With `now` (the page is hidden) it is just cleared.
  function collapse(now = false) {
    rect = null;
    if (!on && !amt) return;
    on = false; nTrail = 0; sp = 0; cx = cy = NaN;
    if (now) { amt = 0; cancelAnimationFrame(raf); raf = 0; draw(); } else wake();
  }

  // ---- the frozen blob (?spot=x,y): drawn once, whenever it may show ----
  function drawFrozen() {
    if (!allowed()) { if (canvas) { amt = 0; nTrail = 0; draw(); } on = false; return; }
    if (!ensure()) return;
    on = true; amt = 1; time = 0; live = 1; still = 0; sp = 0;
    inside = nightUp() ? day : night;
    hx = tx = freeze[0] * F.w; hy = ty = freeze[1] * F.h;
    [.1, .25, .4].forEach((age, i) => trail.set([hx - (i + 1) * .3 * R0, hy, age, .9 * R0, .55], i * TS));
    nTrail = 3;
    draw();
  }

  // ---- the pointer ----
  if (!freeze) {
    stage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      if (!allowed() || document.hidden || (e.target instanceof Element && e.target.closest('a, button'))) return collapse();
      if (!ensure()) return;
      if (!rect) rect = card.getBoundingClientRect();   // once each time the pointer comes in, never while it moves
      tx = (e.clientX - rect.left) / rect.width * F.w; ty = (e.clientY - rect.top) / rect.height * F.h;
      // Has it really moved? (The browser also sends a move when the page changes under a pointer that is at rest.)
      const moved = e.clientX !== cx || e.clientY !== cy;
      cx = e.clientX; cy = e.clientY;
      if (!on) {                                        // it arrives: the head opens where the pointer is
        on = true;
        const other = nightUp() ? day : night;          // the photo that is not up
        // A blob that is still closing keeps the photo it had (so it closes as it opened); it takes the other one
        // only when it opens afresh.
        if (!amt || other !== inside || live <= 0) { amt = 0; inside = other; hx = lx = tx; hy = ly = ty; sp = 0; live = 1; }
        still = 0;                                      // (a blob caught part shrunk grows back from where it is)
      } else if (moved) {
        if (live <= 0) { hx = lx = tx; hy = ly = ty; nTrail = 0; sp = 0; }   // it had shrunk away: it grows back where the pointer is now
        still = 0;
      } else if (live <= 0) return;                     // at rest and gone: stay asleep
      wake();
    }, { passive: true });
    stage.addEventListener('pointerleave', () => collapse(), { passive: true });   // (the fixed header over the stage counts as leaving)
    stage.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') collapse(); }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) collapse(true); });
  }

  size();
  return {
    sync() { if (freeze) drawFrozen(); else if (!allowed()) collapse(); else rect = null; },
    layout() {
      size(); rect = null;
      if (freeze) drawFrozen(); else if (canvas && (on || amt)) { draw(); }
    },
    get state() {
      return { mode, on, running: !!raf, x: hx, y: hy, r: headR, n: nP, shows: inside === day ? 'day' : 'night', live, still, speed: sp };
    },
  };
}
