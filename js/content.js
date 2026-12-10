// Caffeine Villas — content below the opening: reveals, parallax, and the swipeable photo strips.
import { smooth } from './smooth.js';

const reduced = new URLSearchParams(location.search).has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- photo strips: swipe on touch, drag with a mouse, arrows from the keyboard or the buttons ----------
for (const wrap of $$('.strip-wrap')) {
  const strip = wrap.querySelector('.strip'), cards = $$('.snap', strip), count = wrap.querySelector('.strip-count');
  const [prev, next] = $$('.strip-btn', wrap);
  const current = () => {                                   // the card nearest the strip's left edge
    const x = strip.scrollLeft + parseFloat(getComputedStyle(strip).paddingLeft);
    let best = 0, gap = Infinity;
    cards.forEach((c, i) => { const g = Math.abs(c.offsetLeft - x); if (g < gap) { gap = g; best = i; } });
    return best;
  };
  const go = i => {
    const c = cards[Math.max(0, Math.min(cards.length - 1, i))];
    strip.scrollTo({ left: c.offsetLeft - parseFloat(getComputedStyle(strip).paddingLeft), behavior: reduced ? 'auto' : 'smooth' });
  };
  const refresh = () => {
    const i = current(), end = strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 2;
    count.textContent = `${i + 1} / ${cards.length}`;
    prev.disabled = strip.scrollLeft <= 2; next.disabled = end;
  };
  prev.addEventListener('click', () => go(current() - 1));
  next.addEventListener('click', () => go(current() + 1));
  strip.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
  });
  let t;
  strip.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(refresh, 60); }, { passive: true });
  addEventListener('resize', refresh);
  refresh();

  // drag to scroll with a mouse (touch already swipes natively)
  let down = null;
  strip.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) down = { x: e.clientX, left: strip.scrollLeft, moved: false }; });
  addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - down.x;
    if (!down.moved && Math.abs(dx) > 4) { down.moved = true; strip.classList.add('dragging'); }
    if (down.moved) strip.scrollLeft = down.left - dx;
  });
  addEventListener('pointerup', () => {
    if (!down) return;
    const moved = down.moved; down = null;
    if (moved) { strip.classList.remove('dragging'); go(current()); }       // settle on the nearest photo
  });
}

// ---------- around Wayanad: a row in the list and its pin on the compass light up together ----------
{
  const lit = i => $$('.around [data-i]').forEach(el => el.classList.toggle('on', el.dataset.i === i));
  for (const el of $$('.around .pin, .around .places li[data-i]')) {
    el.addEventListener('pointerenter', () => lit(el.dataset.i));
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') lit(null); });
    el.addEventListener('click', () => {
      lit(el.dataset.i);
      if (!el.matches('.pin')) return;
      // the pin's row in the list, brought into view only when it is off screen
      const row = document.querySelector(`.around .places li[data-i="${el.dataset.i}"]`), r = row && row.getBoundingClientRect();
      if (r && (r.top < 0 || r.bottom > innerHeight)) smooth.scrollTo(row, { offset: -innerHeight * .3 });
    });
  }
}

// ---------- reveals ----------
const revealAll = () => $$('.reveal').forEach(el => el.classList.add('in'));
if (reduced || !('IntersectionObserver' in window)) revealAll();
else {
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px', threshold: .08 });
  $$('.reveal').forEach(el => io.observe(el));
}

// ---------- parallax ----------
// data-parallax-inner="a"  the photo slides inside its frame by up to a x its height
// data-parallax-bg="a"     a full-width background that moves slower than the page
// Where each one sits on the page is measured once (and again when the page changes size), so a scroll only does
// arithmetic and writes transforms for the ones within a screen of the view; it never reads the layout.
const inners = $$('[data-parallax-inner]').map(el => ({ el, box: el, img: el.querySelector('img'), a: +el.dataset.parallaxInner, top: 0, h: 0 }));
const backs = $$('[data-parallax-bg]').map(el => ({ el, box: el.parentElement, a: +el.dataset.parallaxBg, top: 0, h: 0 }));
let vh = innerHeight;
// the document Y of an element from its layout offsets (a reveal's or the parallax's own transform does not count)
const docTop = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };
function measure() {
  vh = innerHeight;
  for (const f of [...inners, ...backs]) { f.top = docTop(f.box); f.h = f.box.offsetHeight; }
}
function update(y) {
  for (const f of inners) {
    const top = f.top - y;
    if (top + f.h < -vh || top > vh * 2 || !f.h) continue;
    const rel = Math.max(-1, Math.min(1, (top + f.h / 2 - vh / 2) / vh));
    f.img.style.transform = `translate3d(0, ${(-rel * f.a * 75).toFixed(2)}%, 0)`;
  }
  for (const f of backs) {
    const top = f.top - y;
    if (top + f.h < -vh || top > vh * 2) continue;
    const rel = (top + f.h / 2 - vh / 2) / (vh + f.h);                         // -0.5 .. 0.5 while it crosses the screen
    // it lags behind the page and eases in a little closer as it passes
    f.el.style.transform = `translate3d(0, ${(-rel * f.a * f.h).toFixed(1)}px, 0) scale(${(1.06 - Math.abs(rel) * .12).toFixed(4)})`;
  }
}
if (!reduced && (inners.length || backs.length)) {
  let again = 0;
  const remeasure = () => { if (again) return; again = requestAnimationFrame(() => { again = 0; measure(); update(scrollY); }); };
  measure(); update(scrollY);
  smooth.on(({ y }) => update(y));
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.body);
}