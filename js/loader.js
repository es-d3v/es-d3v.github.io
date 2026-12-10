// Caffeine Villas — the loader on a home's own page: the logo's house fills with coffee beans as the page really
// loads (its fonts and, above all, its first photo; js/progress.js does the counting), then fades and shows the page.
// The main page has the same loader inside js/main.js, where it hands over to the opening.
// While it runs the body has the class "loading"; js/properties.js waits for that to go before the intro plays.
// There is no loader at all when the first photo is already here (so going from one home to the next does not
// replay it), in reduced motion, or with:
//   ?noloader=1   skip it        (?at= and ?t=, which open the film part-way, skip it too)
//   ?rm=1         reduced motion
import { LOGO_SVG } from './logo-data.js';
import { createProgress, beanFill, VB } from './progress.js';

const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) document.documentElement.classList.add('rm');
const body = document.body, logo = document.getElementById('logo');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const first = document.querySelector('.prop-photo');                 // the page's first photo
const here = !first || first.complete;                               // already loaded (a cached visit), or already failed: nothing to wait for

if (!logo || reduced || here || params.has('noloader') || params.has('at') || params.has('t')) {
  body.classList.remove('loading');
  if (logo) logo.remove();
} else {
  logo.innerHTML = LOGO_SVG;
  const svg = logo.querySelector('svg'), fill = beanFill(svg);
  svg.querySelector('#steam').style.opacity = 0;                     // an empty house, no steam: the beans are the progress
  svg.querySelector('#liquid').setAttribute('height', 0);

  function place() {
    const vw = innerWidth, vh = innerHeight, L = vh > vw * 1.05 ? Math.min(vw * .62, vh * .38) : Math.min(vh * .46, vw * .4);
    logo.style.width = L + 'px';
    logo.style.transform = `translate(${(vw - L) / 2}px, ${(vh - L * VB.h / VB.w) / 2}px)`;
  }
  place();
  addEventListener('resize', place);

  // What the beans count (weights add up to 100). After 5.2 s everything counts as done, so it never lasts longer than 6 s.
  const fontLoad = f => (document.fonts && document.fonts.load ? document.fonts.load(f) : Promise.resolve());
  const prog = createProgress({ timeout: 5200 });
  prog.add(25, Promise.resolve());                                   // the code and styles: here already
  prog.add(7, fontLoad('1em Marcellus'));
  prog.add(8, fontLoad('1em "Maven Pro"'));
  prog.add(60, new Promise(res => { first.addEventListener('load', res, { once: true }); first.addEventListener('error', res, { once: true }); }));

  let shown = 0, last = performance.now(), leaving = 0;
  (function tick(now) {
    if (leaving) {                                     // the full house fades, then the page is shown
      const u = clamp((now - leaving) / 450);
      logo.style.opacity = 1 - u;
      if (u < 1) return requestAnimationFrame(tick);
      body.classList.remove('loading');
      removeEventListener('resize', place);
      return logo.remove();
    }
    const dt = Math.min(1, (now - last) / 1000); last = now;
    shown += clamp(prog.raw - shown, 0, .8 * dt);      // at most 80% a second, so the fill is always seen
    fill.set(shown, now);
    if (prog.complete && shown >= 1 && fill.settled(now)) leaving = now;
    requestAnimationFrame(tick);
  })(last);
}
