// Caffeine Villas — one place for moving the page. Everything that scrolls the window by code, or wants to know when
// it has scrolled, goes through `smooth`.
//   smooth.enabled                    true while wheel smoothing is on
//   smooth.y / .target / .velocity    where the page is, where it is heading (px), how fast (px/s)
//   smooth.scrollTo(target, opts)     target: a number, an element, '#id' or 'top'.
//                                     opts: { offset = 0, immediate = false, duration } (duration in seconds). Returns a
//                                     Promise that resolves when the page has arrived or the move was interrupted.
//   smooth.stop()                     cancel a glide and its inertia and stay where the page is
//   smooth.on(fn)                     fn({ y, v, dir }) at most once a frame whenever the page scrolls, whatever
//                                     moved it; returns a function that unsubscribes
//   smooth.topOf(el)                  an element's Y in the document
//   smooth.refresh()                  re-read the page height
// The module starts itself when it is first imported, so a <script type="module" src="js/smooth.js"> tag and an
// import elsewhere share the one instance. Also on window.__smooth.
//
// How it works: the page keeps the browser's own scrolling, and only a mouse wheel or a trackpad is taken over. Each
// wheel step moves a target, and every frame the real window is moved part of the way towards it (scrollTo with
// behavior 'instant'), so the page glides on and comes to rest by itself. Because the real window moves (no transforms),
// sticky elements, the scrollbar, find-in-page, anchors, scroll restoration and everything that reads scrollY keep
// working. Anything else that moves the page (the scrollbar, keys, find-in-page, an anchor) is followed: a key, a click
// or a touch stops a glide at once, and the page's own position is taken over. Touch scrolling is never intercepted:
// phones already have their own momentum. Nothing runs between movements.
//   ?smooth=0   wheel smoothing off
//   ?rm=1       reduced motion: wheel smoothing off and every move made by code is instant
import { isLocked } from './lock.js';

const root = document.documentElement;
const params = new URLSearchParams(location.search);
if (params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.add('rm');
const reduced = () => root.classList.contains('rm');
const enabled = !reduced() && params.get('smooth') !== '0';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const topOf = el => el.getBoundingClientRect().top + window.scrollY;

// ---------- the page's height, kept up to date without reading it on every wheel step ----------
let max = 0;
const refresh = () => { max = Math.max(0, root.scrollHeight - window.innerHeight); };
refresh();
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(refresh);
  ro.observe(root);
  if (document.body) ro.observe(document.body);
  else addEventListener('DOMContentLoaded', () => ro.observe(document.body), { once: true });
}

// ---------- the moving part ----------
let cur = window.scrollY, target = cur;   // where the page is drawn, where it is heading
let lastSet = cur;                         // the last position this module wrote, to tell its own scrolls from others
let tau = .16;                             // how long the page takes to catch up with the wheel (s)
let raf = 0, last = 0;
let glide = null;                          // a move made by scrollTo(): { from, goal(), dur, t0, done }

function put(y) {
  lastSet = y;
  window.scrollTo({ top: y, behavior: 'instant' });   // 'instant' always: the homes' pages set scroll-behavior: smooth
}
function run() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function halt() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (glide) { const g = glide; glide = null; g.done(); }
}
// stop whatever is moving and take the page's own position as the truth
function adopt() { halt(); cur = target = lastSet = window.scrollY; }
// the page moved under a glide by something else: the browser keeping the view steady while a section above grows
// as it is drawn (scroll anchoring), the scrollbar, find-in-page. The glide carries on from the new place; a glide
// that keeps being moved (a scrollbar drag) gives way.
function foreign(y) {
  const d = y - lastSet;
  if (glide) { if (++glide.bumps > 2) return adopt(); glide.from += d; }
  cur += d; target = clamp(target + d, 0, max); lastSet = y;
}

function frame(now) {
  raf = 0;
  const dt = last ? clamp((now - last) / 1000, 0, .05) : 1 / 60;
  last = now;
  if (isLocked()) { adopt(); return; }     // an intro is holding the page (js/lock.js)
  // something else moved the page since the last frame; the scroll listener below normally sees it first, this
  // catches it even when no scroll event came in between
  if (Math.abs(window.scrollY - lastSet) > 2) { foreign(window.scrollY); if (!glide && cur === target) return; }
  if (glide) {
    const g = glide;
    if (!g.t0) g.t0 = now;
    const p = clamp((now - g.t0) / (g.dur * 1000), 0, 1), goal = g.goal();
    if (p >= 1) {
      glide = null; cur = target = goal; put(goal);
      settle(g.goal, g.done, 2);           // late layout (sections that render as they arrive) can still move the goal
      return;
    }
    cur = target = g.from + (goal - g.from) * easeInOut(p);
    put(cur);
  } else {
    cur += (target - cur) * (1 - Math.exp(-dt / tau));
    if (Math.abs(target - cur) < .5) { cur = target = Math.round(target); put(cur); return; }
    put(cur);
  }
  raf = requestAnimationFrame(frame);
}

// a couple of follow-up frames after an instant move or the end of a glide: if the goal moved, go there
function settle(goal, done, frames) {
  requestAnimationFrame(() => {
    if (raf) return done();                // something else has started moving the page
    const y = goal();
    if (Math.abs(window.scrollY - y) > 1) { cur = target = y; put(y); }
    if (frames > 1) settle(goal, done, frames - 1); else done();
  });
}

// ---------- the wheel ----------
// true when something under the pointer can itself scroll that way (a list, the full text of a review, the gallery):
// that is left to the browser. The walk stops before <body>, which reads as scrollable because of its overflow-x.
function innerScroller(el, d) {
  for (; el && el !== document.body && el !== root; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') continue;
    if (d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
    if (cs.overscrollBehaviorY !== 'auto') return true;   // it is at its end and does not pass the scroll on
  }
  return false;
}
// the page itself cannot be scrolled by hand at the moment (the loader, an open menu that holds it)
function pageHeld() {
  const r = getComputedStyle(root).overflowY;
  if (r === 'hidden' || r === 'clip') return true;
  if (r !== 'visible' || !document.body) return false;
  const b = getComputedStyle(document.body).overflowY;    // body's overflow only reaches the window when html's is visible
  return b === 'hidden' || b === 'clip';
}

function onWheel(e) {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;      // zoom, sideways, or already handled
  if (isLocked() || root.classList.contains('gal-on')) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const vh = window.innerHeight;
  let d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? vh * .9 : 1);
  if (!d) return;
  d = clamp(d, -vh * 1.2, vh * 1.2);
  if (innerScroller(e.target instanceof Element ? e.target : null, d) || pageHeld()) return;
  e.preventDefault();
  // a mouse wheel moves in notches and gets a longer glide; a trackpad already has its own momentum
  const mouse = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && e.wheelDeltaY % 120 === 0);
  tau = mouse ? .16 : .07;
  if (glide) adopt();
  if (!raf) { cur = target = lastSet = window.scrollY; refresh(); }             // starting from rest
  target = clamp(target + d, 0, max);
  run();
}

// ---------- everything else that moves the page ----------
const subs = new Set();
let lastY = window.scrollY, lastT = performance.now(), queued = false, v = 0, dir = 0;
function emit() {
  queued = false;
  const y = window.scrollY, now = performance.now(), dt = Math.max(1, now - lastT) / 1000;
  v = (y - lastY) / dt; dir = Math.sign(y - lastY) || dir; lastY = y; lastT = now;
  for (const fn of subs) fn({ y, v, dir });
}
addEventListener('scroll', () => {
  const y = window.scrollY;
  if (!raf) cur = target = lastSet = y;                                         // at rest: follow whatever moved it
  else if (Math.abs(y - lastSet) > 2) foreign(y);                               // the scrollbar, find-in-page, scroll anchoring
  if (subs.size && !queued) { queued = true; requestAnimationFrame(emit); }
}, { passive: true });

if (enabled) addEventListener('wheel', onWheel, { passive: false });
// a key, a touch or a click stops a glide where it is (keys then scroll natively)
const interrupt = () => { if (raf || glide) adopt(); };
addEventListener('keydown', e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) interrupt(); });
addEventListener('pointerdown', interrupt, { passive: true });
addEventListener('touchstart', interrupt, { passive: true });
addEventListener('pageshow', () => { refresh(); adopt(); });
addEventListener('resize', () => { refresh(); if (raf || glide) adopt(); else cur = target = lastSet = window.scrollY; });
document.addEventListener('visibilitychange', adopt);

// ---------- moves made by code ----------
function goalOf(t, offset) {
  let el = null;
  if (t === 'top') return { goal: () => 0, el };
  if (typeof t === 'number') return { goal: () => clamp(Math.round(t + offset), 0, max), el };
  el = typeof t === 'string' ? document.querySelector(t) : t;
  if (!(el instanceof Element)) return null;
  // an element is re-read every time, so a section that grows or shrinks on the way cannot make the move miss
  return { goal: () => { refresh(); return clamp(Math.round(topOf(el) + offset), 0, max); }, el };
}

export const smooth = {
  enabled,
  get y() { return window.scrollY; },
  get target() { return raf ? target : window.scrollY; },
  get velocity() { return v; },
  scrollTo(t, { offset = 0, immediate = false, duration } = {}) {
    const g = goalOf(t, offset);
    if (!g) return Promise.resolve();
    adopt();
    if (immediate || reduced()) {
      const y = g.goal();
      cur = target = y; put(y);
      return new Promise(done => settle(g.goal, done, 2));
    }
    const from = window.scrollY, dist = Math.abs(g.goal() - from);
    if (dist < 1) return Promise.resolve();
    return new Promise(done => {
      glide = { from, goal: g.goal, dur: duration ?? clamp(.45 + dist / 3000, .6, 1.1), t0: 0, bumps: 0, done };
      run();
    });
  },
  stop: adopt,
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
  topOf,
  refresh,
};
// for checking from the console
Object.defineProperty(smooth, 'state', { get: () => ({ y: window.scrollY, cur, target, lastSet, max, tau, moving: !!raf, glide: !!glide }) });
window.__smooth = smooth;
export default smooth;
