// Caffeine Villas — the page stays put while an animation plays (now only a home's intro on its own page).
// Each animation registers a function that says, every frame, where the page must stay (a scroll position) or null.
// Nothing is remembered between frames, so a lock can never outlive its animation; a cap frees the page anyway if an
// animation fails to finish. A menu jump releases the lock for a moment so the page can move.
// Nothing runs and nothing listens until the first animation asks, and it all stops again when the last one is done:
//   const off = addLock(fn);  ...  off();      // the animation has finished: it no longer holds the page
// Off with ?lock=0, ?prop and reduced motion.
const params = new URLSearchParams(location.search);
const off = params.get('lock') === '0' || params.has('prop') || params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const CAP_MS = 16000;                 // longest the page may be held in one go
const root = document.documentElement;
const askers = [];
let at = null, since = 0, capped = false, freeUntil = 0, locks = 0, raf = 0;

export function addLock(fn) {
  askers.push(fn);
  if (!off && !raf) { listen(true); raf = requestAnimationFrame(tick); }
  return () => {
    const i = askers.indexOf(fn);
    if (i < 0) return;
    askers.splice(i, 1);
    if (!askers.length) stop();
  };
}
export const isLocked = () => at !== null;
export function release(ms = 700) { freeUntil = performance.now() + ms; set(null); }
// go straight to a place on the page
export function jumpTo(y) {
  release();
  scrollTo({ top: Math.max(0, Math.round(y)), behavior: 'instant' });
}

function set(y) {
  if (y !== null && at === null) locks++;
  at = y;
  // phones have no scrollbar to lose, so the page is simply made unscrollable; with a scrollbar that would make the
  // page jump sideways, so there the wheel and keys are swallowed instead and the page is put back if it moves
  root.classList.toggle('locked', y !== null && innerWidth - root.clientWidth < 1);
  if (y !== null && Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
}

function tick(now) {
  raf = 0;
  let y = null;
  if (now >= freeUntil) for (const ask of askers) { const v = ask(); if (v != null) { y = Math.round(v); break; } }
  if (y === null) capped = false;
  else if (at === null) since = now;
  else if (now - since > CAP_MS) capped = true;
  set(capped ? null : y);
  raf = requestAnimationFrame(tick);
}
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0; capped = false;
  set(null);
  listen(false);                      // no held page: the touch and wheel listeners go, so scrolling is not slowed
}

const onWheel = e => { if (at !== null && !e.ctrlKey) e.preventDefault(); };
const onTouch = e => { if (at !== null && e.cancelable) e.preventDefault(); };
const onKey = e => {
  if (at === null) return;
  const scrolls = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)
    || (e.key === ' ' && !(e.target instanceof Element && e.target.closest('a, button, input, textarea, select')));
  if (scrolls) e.preventDefault();
};
const onScroll = () => { if (at !== null && Math.abs(scrollY - at) > 1) scrollTo({ top: at, behavior: 'instant' }); };
function listen(on) {
  const f = (on ? window.addEventListener : window.removeEventListener).bind(window);
  f('wheel', onWheel, { passive: false });
  f('touchmove', onTouch, { passive: false });
  f('keydown', onKey);
  f('scroll', onScroll, { passive: true });
}
window.__lock = { get on() { return at !== null; }, get at() { return at; }, get count() { return locks; }, get askers() { return askers.length; }, get running() { return !!raf; }, off };   // for checking from the console
