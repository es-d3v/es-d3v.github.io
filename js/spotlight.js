// Caffeine Villas — the pointer's blob on the main page's hero (desktop, mouse only).
//
// Where the mouse is, the photo that is NOT up shows through: the night photo by day, the day photo by night. The
// window is a soft blob with a liquid edge. Its head follows the pointer with a little lag and leaves a short trail
// that shrinks away behind it; head and trail melt into one body.
//
// It is its own canvas (.spot) inside the photo card, above the two photos and under the card's shade and the title.
// Nothing is made until the pointer first moves over the hero: no canvas, no WebGL context, no textures. It draws
// only while something moves: a still pointer leaves one still picture and no frame loop.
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
//   state            { mode: 'webgl' | '2d' | 'off', on, running, x, y, r, n, shows: 'night' | 'day' }
//
// Two renderers. WebGL: the blob is the smooth union of up to ten circles (the head and nine trail samples), with a
// slow ripple along its rim, drawn in one call on the box that holds it. Canvas 2D (no WebGL, or the context was
// lost): the same circles as a plain clipping path. Neither: nothing happens.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = t => 1 - Math.pow(1 - t, 3);

const MAX = 10;                // circles: the head and up to nine trail samples
const LAG_S = .09;             // the head closes the gap to the pointer with this time constant
const GROW_S = .25;            // the head opens in this time when the pointer arrives
const SHUT_S = .2;             // and closes in this time when it leaves
const TRAIL_S = .55;           // a trail sample lives this long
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
uniform float uRatio, uH, uR0, uT, uLift;   // canvas px per CSS px, canvas height in px, the head's full radius, the time, the relighting
uniform vec4 uFit;                   // where the photo lies in the card: x, y, width, height
uniform vec3 uP[${MAX}];             // the circles: x, y, radius (0: not in use)
void main() {
  vec2 px = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uRatio;
  // the rim ripples: the blob is measured from a point pushed a little to and fro
  vec2 q = px + .09 * uR0 * vec2(sin(px.y / uR0 * 2.6 + uT * 1.7), cos(px.x / uR0 * 2.3 + uT * 1.3));
  // distance to the nearest circle's edge, with a smooth minimum so that neighbours neck into one body
  float d = 1e5, k = .35 * uR0;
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
  let inside = night;                                   // the photo in the blob: chosen as the blob opens and kept until it has closed
  const trail = new Float32Array(9 * 3);                // x, y, age for each sample, newest first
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
    for (const name of ['uTex', 'uRatio', 'uH', 'uR0', 'uT', 'uLift', 'uFit', 'uP']) U[name] = gl.getUniformLocation(prog, name);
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
  // The circles to draw, into P: the head first, then the trail.
  function collect() {
    nP = 0;
    const r = R0 * easeOut(amt);
    if (r > .01) { P[0] = hx; P[1] = hy; P[2] = r; nP = 1; }
    for (let i = 0; i < nTrail && nP < MAX; i++) {
      const life = 1 - trail[i * 3 + 2] / TRAIL_S;
      if (life <= 0) continue;
      P[nP * 3] = trail[i * 3]; P[nP * 3 + 1] = trail[i * 3 + 1]; P[nP * 3 + 2] = .9 * R0 * Math.pow(life, 1.5);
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

  // ---- the loop: runs only while something is moving ----
  function frame(now) {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    time += dt;
    // the head opens or closes, and closes the gap to the pointer
    amt = on ? Math.min(1, amt + dt / GROW_S) : Math.max(0, amt - dt / SHUT_S);
    if (on) {
      const f = 1 - Math.exp(-dt / LAG_S);
      hx += (tx - hx) * f; hy += (ty - hy) * f;
      if (Math.hypot(hx - lx, hy - ly) >= .3 * R0) {    // far enough from the last sample: drop a new one here
        trail.copyWithin(3, 0, 24);
        trail[0] = lx = hx; trail[1] = ly = hy; trail[2] = 0;
        nTrail = Math.min(9, nTrail + 1);
      }
    }
    // the trail ages; the oldest samples are at the end
    for (let i = 0; i < nTrail; i++) trail[i * 3 + 2] += dt;
    while (nTrail && trail[(nTrail - 1) * 3 + 2] >= TRAIL_S) nTrail--;
    draw();
    const moving = on ? (amt < 1 || nTrail > 0 || Math.hypot(tx - hx, ty - hy) > .3) : amt > 0;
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
    on = false; nTrail = 0;
    if (now) { amt = 0; cancelAnimationFrame(raf); raf = 0; draw(); } else wake();
  }

  // ---- the frozen blob (?spot=x,y): drawn once, whenever it may show ----
  function drawFrozen() {
    if (!allowed()) { if (canvas) { amt = 0; nTrail = 0; draw(); } on = false; return; }
    if (!ensure()) return;
    on = true; amt = 1; time = 0;
    inside = nightUp() ? day : night;
    hx = tx = freeze[0] * F.w; hy = ty = freeze[1] * F.h;
    [.1, .25, .4].forEach((age, i) => { trail[i * 3] = hx - (i + 1) * .3 * R0; trail[i * 3 + 1] = hy; trail[i * 3 + 2] = age; });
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
      if (!on) {                                        // it arrives: the head opens where the pointer is
        on = true;
        const other = nightUp() ? day : night;          // the photo that is not up
        // A blob that is still closing keeps the photo it had (so it closes as it opened); it takes the other one
        // only when it opens afresh.
        if (!amt || other !== inside) { amt = 0; inside = other; hx = lx = tx; hy = ly = ty; }
      }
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
      return { mode, on, running: !!raf, x: hx, y: hy, r: R0 * easeOut(amt), n: nP, shows: inside === day ? 'day' : 'night' };
    },
  };
}
