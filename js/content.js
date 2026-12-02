// Caffeine Villas — content below the opening: reveals, parallax, and the swipeable photo strips.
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
      if (el.matches('.pin')) document.querySelector(`.around .places li[data-i="${el.dataset.i}"]`).scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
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
const inners = $$('[data-parallax-inner]').map(el => ({ el, img: el.querySelector('img'), a: +el.dataset.parallaxInner }));
const backs = $$('[data-parallax-bg]').map(el => ({ el, img: el.querySelector('img'), a: +el.dataset.parallaxBg }));
let ticking = false;
function update() {
  ticking = false;
  if (reduced) return;
  const vh = innerHeight;
  for (const f of inners) {
    const r = f.el.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 200 || !r.height) continue;
    const rel = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh));
    f.img.style.transform = `translate3d(0, ${(-rel * f.a * 75).toFixed(2)}%, 0)`;
  }
  for (const f of backs) {
    const r = f.el.parentElement.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 200) continue;
    const rel = (r.top + r.height / 2 - vh / 2) / (vh + r.height);            // -0.5 .. 0.5 while it crosses the screen
    // it lags behind the page and eases in a little closer as it passes
    f.el.style.transform = `translate3d(0, ${(-rel * f.a * r.height).toFixed(1)}px, 0) scale(${(1.06 - Math.abs(rel) * .12).toFixed(4)})`;
  }
}
function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
update();
