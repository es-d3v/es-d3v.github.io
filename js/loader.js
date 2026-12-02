// Caffeine Villas — the loader on a home's own page: the house fills with coffee beans, which leave by the chimney
// as steam, and again, until the page's first photo is ready. (The main page has the same loader inside js/main.js,
// where it hands over to the opening.) While it runs the body has the class "loading"; js/properties.js waits for it.
//   ?noloader=1   skip it
import { LOGO_SVG } from './logo-data.js';

const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body, logo = document.getElementById('logo');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bez = (a, c, b, t) => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

const VB = { w: 1300, h: 1250 }, MOUTH = { x: 370, y: 388 }, THROAT = { x: 372, y: 640 };   // the logo's box, its chimney mouth and throat
const CYCLE = 3.6, FILL_DONE = 1.6;

if (!logo || reduced || params.has('noloader') || params.has('at') || params.has('t')) {
  body.classList.remove('loading');
  if (logo) logo.remove();
} else {
  logo.innerHTML = LOGO_SVG;
  const svg = logo.querySelector('svg'), steam = svg.querySelector('#steam');
  const beans = [...svg.querySelectorAll('.bean')].map(el => ({ el, cx: +el.dataset.cx, cy: +el.dataset.cy, rot: +el.dataset.rot, i: +el.dataset.i }));
  [...beans].sort((a, b) => b.cy - a.cy).forEach((b, k, arr) => { b.r = k / (arr.length - 1); });   // 0 at the floor, 1 at the roof
  svg.querySelector('#house-outline').style.strokeDashoffset = 0;
  svg.querySelector('#chimney').style.opacity = 1;
  svg.querySelector('#liquid').setAttribute('height', 0);

  const setBean = (b, x, y, s, o) => { b.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${b.rot}) scale(${s.toFixed(3)})`); b.el.style.opacity = o; };
  function frame(c) {                                  // c: seconds within the cycle
    for (const b of beans) {
      const eu = clamp((c - (1.9 + (1 - b.r) * .95)) / .6);                     // leaving, top beans first
      if (eu > 0) {
        if (eu < .5) { const v = easeInOut(eu / .5), pt = bez({ x: b.cx, y: b.cy }, THROAT, MOUTH, v); setBean(b, pt.x, pt.y, lerp(1, .5, v), 1); }
        else { const v = (eu - .5) / .5; setBean(b, MOUTH.x - 10 * v + Math.sin(v * 4.5 + b.i) * 26 * v, MOUTH.y - v * 260, lerp(.5, .1, v), 1 - v); }
      } else {                                                                  // filling, floor beans first
        const u = (c - b.r * 1.1) / .42;
        if (u <= 0) setBean(b, MOUTH.x, MOUTH.y, .3, 0);
        else { const t = easeOut(clamp(u)), pt = bez(MOUTH, THROAT, { x: b.cx, y: b.cy }, t); setBean(b, pt.x, pt.y, lerp(.35, 1, t), clamp(u * 5)); }
      }
    }
    steam.style.opacity = .2 + .8 * smooth(1.9, 2.3, c) * (1 - smooth(3.2, 3.55, c));
  }
  function place() {
    const vw = innerWidth, vh = innerHeight, L = vh > vw * 1.05 ? Math.min(vw * .62, vh * .38) : Math.min(vh * .46, vw * .4);
    logo.style.width = L + 'px';
    logo.style.transform = `translate(${(vw - L) / 2}px, ${(vh - L * VB.h / VB.w) / 2}px)`;
  }
  place();
  addEventListener('resize', place);

  // ready when the page's first photo has loaded; never wait longer than 6 s
  let ready = false;
  const first = document.querySelector('.prop-photo');
  const go = () => { ready = true; };
  if (!first || (first.complete && first.naturalWidth)) go();
  else { first.addEventListener('load', go, { once: true }); first.addEventListener('error', go, { once: true }); setTimeout(go, 6000); }

  const t0 = performance.now();
  let prev = 0, leaving = 0;
  (function tick(now) {
    if (leaving) {                                     // the full house fades, then the page is shown
      const u = clamp((now - leaving) / 450);
      logo.style.opacity = 1 - u;
      if (u < 1) return requestAnimationFrame(tick);
      body.classList.remove('loading');
      removeEventListener('resize', place);
      return logo.remove();
    }
    const t = (now - t0) / 1000, c = t % CYCLE;
    // leave at the moment the house is full (the crossing test catches slow frames that jump over that moment)
    const full = (c >= FILL_DONE && c <= 1.9) || (prev < FILL_DONE && c >= FILL_DONE);
    prev = c;
    if (ready && t >= FILL_DONE && full) { frame(FILL_DONE); leaving = now; }
    else frame(c);
    requestAnimationFrame(tick);
  })(t0);
}
