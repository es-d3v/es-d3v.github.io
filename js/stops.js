// Caffeine Villas — scroll stops. Turn off with ?stops=0 (for comparing).
//
// A "gate" sits at each place the page is meant to pause: the finished logo with its name, each home's start (where
// its icon turns into its photo), then amenities, around Wayanad and contact. A wheel, trackpad or touch
// scroll that starts above a gate is caught at it; the next scroll carries on. Nothing is ever pulled towards a gate,
// and slow scrolling between gates is untouched. Only downward scrolling is gated. Keyboard, the scrollbar and links
// are left alone.
import { isLocked } from './lock.js';

const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const off = params.get('stops') === '0' || params.has('p') || params.has('prop') || reduced;

const $$ = s => [...document.querySelectorAll(s)];
const QUIET = 180;                   // ms without wheel or scroll events before a gesture counts as over

function gates() {
  const y0 = scrollY, top = el => el.getBoundingClientRect().top + y0, out = [];
  // where the opening rests on the finished logo (js/main.js); only while that play has not finished, so that once
  // the logo has been seen the next scroll is never spent on this stop
  const cv = window.__cv;
  if (cv && cv.first && cv.p < cv.LOGO_P - .001) out.push({ name: 'logo', y: cv.logoY });   // never on a replay: a scroll then goes straight on
  for (const s of $$('.prop')) out.push({ name: s.dataset.prop, y: top(s) });   // each home's start, where its icon turns into its photo
  for (const id of ['amenities', 'around', 'contact']) { const el = document.getElementById(id); if (el) out.push({ name: id, y: top(el) }); }
  out.sort((a, b) => a.y - b.y);
  return out.filter((g, i) => i === 0 || g.y - out[i - 1].y > 40).map(g => ({ name: g.name, y: Math.round(g.y) }));
}
const nextGate = from => gates().find(g => g.y > from + 8) || null;

// One gesture at a time: where it began, the gate ahead of that point, and whether it has been caught there.
const st = { source: null, gate: null, held: false, est: 0, lastWheel: 0, lastDy: 0, minDy: Infinity, heldAt: 0, touching: false, dragged: false, touchY: 0, idle: 0, wheelEnd: 0, caught: 0 };

function begin(source, from) {
  st.source = source; st.gate = nextGate(from); st.held = false; st.est = from; st.minDy = Infinity;
}
function end() { st.source = null; st.gate = null; st.held = false; }

function hold(smooth) {
  st.held = true; st.heldAt = performance.now(); st.caught++;
  st.minDy = Infinity;                          // from here on, "a new push" is judged against the fading tail only
  scrollTo({ top: st.gate.y, behavior: smooth ? 'smooth' : 'instant' });
}

// ---------- wheel and trackpad ----------
function onWheel(e) {
  if (e.ctrlKey || !e.deltaY) return;                                           // pinch-zoom, sideways scroll
  if (isLocked()) { end(); return; }                                            // an animation is holding the page (js/lock.js)
  const now = performance.now(), dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
  if (dy < 0) { if (st.source === 'wheel') end(); st.lastWheel = now; st.lastDy = dy; return; }   // scrolling up is never gated
  clearTimeout(st.wheelEnd);                                                    // the gesture is over once the wheel goes quiet
  st.wheelEnd = setTimeout(() => { if (st.source === 'wheel') end(); }, QUIET);
  const fresh = st.source !== 'wheel' || now - st.lastWheel > QUIET
    // a trackpad keeps sending fading events after the fingers lift; a clear jump in size while held is a new push
    || (st.held && now - st.heldAt > 250 && dy > 12 && dy > st.minDy * 3);
  if (fresh) begin('wheel', scrollY);
  st.lastWheel = now; st.lastDy = dy; st.minDy = Math.min(st.minDy, dy);
  if (!st.gate) return;
  if (st.held) { e.preventDefault(); return; }                                  // the rest of this gesture is swallowed
  st.est = Math.max(st.est, scrollY) + dy;                                      // where the browser is about to take the page
  if (st.est >= st.gate.y) { e.preventDefault(); hold(true); }
}

// ---------- touch ----------
function onTouchStart(e) {
  st.touching = true; st.dragged = false; st.touchY = e.touches[0].clientY;
  begin('touch', scrollY);
}
function onTouchMove(e) {
  if (!st.dragged && Math.abs(e.touches[0].clientY - st.touchY) > 6) st.dragged = true;   // a tap never arms a gate
}
function onTouchEnd(e) { if (!e.touches.length) st.touching = false; }

function stopMomentum() {                       // a flick keeps rolling after the finger lifts; this is what halts it
  const root = document.documentElement;
  root.style.overflow = 'hidden';
  scrollTo(0, st.gate.y);
  requestAnimationFrame(() => { root.style.overflow = ''; if (st.gate && st.held) scrollTo(0, st.gate.y); });
}

// ---------- the safety net: whatever the input did, the page does not rest past a held gate ----------
function onScroll() {
  if (isLocked()) { end(); return; }
  clearTimeout(st.idle);
  st.idle = setTimeout(() => {                                                  // scrolling has stopped
    if (st.source === 'touch' && !st.touching) end();                           // finger up and the page at rest: the flick is over
  }, QUIET);
  if (!st.gate) return;
  const past = scrollY > st.gate.y + 1;
  if (st.source === 'wheel' && past && performance.now() - st.lastWheel < QUIET) {
    if (!st.held) hold(false); else scrollTo(0, st.gate.y);
  }
  if (st.source === 'touch' && st.dragged && past) {
    if (!st.held) { st.held = true; st.heldAt = performance.now(); st.caught++; }
    stopMomentum();
  }
}

if (!off) {
  addEventListener('wheel', onWheel, { passive: false });
  addEventListener('touchstart', onTouchStart, { passive: true });
  addEventListener('touchmove', onTouchMove, { passive: true });
  addEventListener('touchend', onTouchEnd, { passive: true });
  addEventListener('touchcancel', onTouchEnd, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
}
window.__stops = { on: !off, gates, get state() { return { source: st.source, gate: st.gate, held: st.held, caught: st.caught }; } };   // for checking from the console
