// Caffeine Villas — "What guests say": the Google rating, and guests' reviews rolling past in a loop.
// Everything shown comes from data/reviews.json, so it can be changed in that one file with no change to the page.
// A review is shown only if its text has been pasted in (with its star rating).
//   Wide screens: one row. The cards sit high and low by turns, and a wavy line runs behind them like a ribbon: over
//     each high card, down through the gap, under each low card. Coffee beans travel along it.
//   Phones: two rows of smaller cards moving in opposite directions, with the wavy line and its beans between them.
// A review too long for its card ends in an ellipsis and gets "Read more", which opens the whole of it.
//   ?demo=1   show placeholder cards (to see the design before any review text is in the file)
//   ?rm=1     reduced motion: nothing rolls; the rows can be swiped or scrolled sideways instead
const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const box = document.getElementById('reviews');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const DEMO = Array.from({ length: 6 }, () => ({ name: 'Guest name', when: 'Month 2026', stars: 5,
  text: 'A guest’s review appears here once its text has been pasted into data/reviews.json. This placeholder card only shows when ?demo=1 is in the address.' }));

function card(q) {
  const c = el('figure', 'quote'), top = el('div', 'quote-top'), who = el('div', 'quote-who');
  const n = Math.min(5, Math.max(1, Math.round(+q.stars || 5)));
  const when = el('p', 'quote-when', q.when || '');
  when.append(el('span', 'quote-src', (q.when ? ' · ' : '') + 'on Google'));          // left off on the small phone cards
  who.append(el('p', 'quote-name', q.name), when);
  top.append(el('span', 'quote-av', (q.name || '?').trim().charAt(0).toUpperCase()), who);
  const stars = el('p', 'quote-stars');
  stars.setAttribute('role', 'img'); stars.setAttribute('aria-label', `${n} out of 5 stars`);
  for (let i = 0; i < 5; i++) stars.append(el('span', i < n ? 'on' : '', '★'));
  c.append(top, stars, el('blockquote', null, q.text.trim()));
  return c;
}

function roll(band, list) {
  const canvas = band.querySelector('.reviews-wave'), ctx = canvas.getContext('2d');
  const phone = matchMedia('(max-width: 600px)');
  const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold-mark').trim() || '#b0862a';
  let rows = [], two = false, wave = () => 0, slope = () => 0, beans = [], beanPeriod = 1;
  let W = 0, H = 0, speed = reduced ? 0 : 1, want = speed, last = 0, seen = false, held = false;

  // ---------- the rows ----------
  function build() {
    band.querySelectorAll('.reviews-track').forEach(t => t.remove());
    two = phone.matches && list.length >= 4;
    band.classList.toggle('two', two);
    band.style.height = '';
    const parts = two ? [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)] : [list];
    rows = parts.map((part, r) => {
      const track = el('div', 'reviews-track');
      band.append(track);
      const first = part.map(card);
      track.append(...first);
      const cs = getComputedStyle(band), cardW = first[0].offsetWidth, pitch = cardW + parseFloat(cs.getPropertyValue('--gap'));
      let per = part.length;                          // cards in one turn of the loop
      if (!two && per % 2) per *= 2;                  // one row: an even number, so high and low still alternate where the loop joins
      const copies = Math.max(2, Math.ceil((band.clientWidth + pitch) / (pitch * per)) + 1) * (per / part.length);
      for (let k = 1; k < copies; k++) for (const q of part) { const c = card(q); c.setAttribute('aria-hidden', 'true'); track.append(c); }
      return { track, cardW, pitch, cardH: first[0].offsetHeight, period: pitch * per, off: r ? pitch * .5 : 0, dir: r ? -1 : 1 };
    });
    const cs = getComputedStyle(band), amp = parseFloat(cs.getPropertyValue('--amp')) || 0, a = rows[0];
    if (two) {                                        // the line runs between the two rows, in its own space
      const A = (parseFloat(cs.getPropertyValue('--row-gap')) || 50) / 2 - 9, L = 190;
      wave = x => A * Math.sin(2 * Math.PI * x / L);
      slope = x => A * 2 * Math.PI / L * Math.cos(2 * Math.PI * x / L);
      beanPeriod = L * 4;
      beans = Array.from({ length: 8 }, (_, j) => ({ u: j * beanPeriod / 8 + (j % 3) * 9, size: .82 + ((j * 37) % 10) / 34, spin: (j * 53) % 360 }));
    } else {                                          // the line crests above each high card and dips below each low one, crossing in the gaps
      const A = a.cardH / 2 + amp + 30;
      wave = x => -A * Math.cos(Math.PI * (x - a.cardW / 2) / a.pitch);
      slope = x => A * Math.PI / a.pitch * Math.sin(Math.PI * (x - a.cardW / 2) / a.pitch);
      band.style.height = Math.round(2 * (A + 20)) + 'px';
      band.style.setProperty('--bead', (wave(a.cardW) + amp).toFixed(1) + 'px');   // where the line meets a high card's edge, from the card's middle
      beanPeriod = a.period;
      beans = Array.from({ length: Math.ceil(a.period / (a.pitch * .5)) }, (_, j) => ({ u: j * a.pitch * .5 + (j % 3) * 23, size: 1 + ((j * 37) % 10) / 24, spin: (j * 53) % 360 }));
    }
    size(); fit();
    if (reduced) draw(0);
  }

  // Each review gets as many lines as its card has room for; one that needs more ends in an ellipsis and gets "Read more".
  function fit() {
    for (const row of rows) for (const c of row.track.children) {
      const b = c.querySelector('blockquote');
      b.style.webkitLineClamp = 'unset'; b.style.display = 'block'; b.style.maxHeight = '';
      const room = b.clientHeight, whole = b.scrollHeight, line = parseFloat(getComputedStyle(b).lineHeight) || 22;
      b.style.display = '';
      const lines = Math.max(2, Math.floor((room + 2) / line));
      b.style.webkitLineClamp = lines;
      b.style.maxHeight = lines * line + 'px';      // without this a part of the next line shows under the last one
      const cut = whole > room + 2, more = c.querySelector('.quote-more');
      c.classList.toggle('cut', cut);
      if (cut && !more) c.append(el('span', 'quote-more', 'Read more'));
      if (!cut && more) more.remove();
    }
  }

  // ---------- the line and its beans ----------
  function size() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = band.clientWidth; H = band.clientHeight;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  function bean(x, y, a, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s);
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 6.6, 0, 0, Math.PI * 2); ctx.fillStyle = gold; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8.4, .6); ctx.bezierCurveTo(-3, -3.4, 3, 3.4, 8.4, -.6);                 // the crease
    ctx.strokeStyle = 'rgba(3, 34, 10, .85)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  }
  function draw(time) {
    const mid = H / 2, shift = two ? time * 14 : rows[0].off;                     // one row: the line travels with its cards
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath();
    for (let x = -8; x <= W + 8; x += 6) ctx.lineTo(x, mid + wave(x + shift));
    ctx.strokeStyle = 'rgba(187, 157, 79, .7)'; ctx.lineWidth = 2; ctx.setLineDash([1, 9]); ctx.lineCap = 'round'; ctx.stroke(); ctx.setLineDash([]);
    for (const b of beans) {
      const u = ((b.u + time * 46) % beanPeriod + beanPeriod) % beanPeriod;
      for (let x = u - (shift % beanPeriod) - beanPeriod; x < W + 20; x += beanPeriod) {
        if (x < -20) continue;
        bean(x, mid + wave(x + shift), Math.atan(slope(x + shift)) + Math.sin(time * 1.3 + b.spin) * .35, b.size);
      }
    }
  }
  function tick(now) {
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    speed += (want - speed) * Math.min(1, dt * 5);                                  // ease in and out of a hold
    if (seen) {
      for (const r of rows) {
        r.off = ((r.off + r.dir * (two ? 62 : 44) * speed * dt) % r.period + r.period) % r.period;
        r.track.style.transform = `translate3d(${(-r.off).toFixed(2)}px, 0, 0)`;
      }
      draw(now / 1000);
    }
    raf = seen ? requestAnimationFrame(tick) : 0;                                  // off screen: no frames at all
  }

  // ---------- "Read more": the whole of a long review, opened over the page ----------
  const full = el('div', 'quote-full');
  full.hidden = true;
  document.body.append(full);
  const set = () => { want = held || !full.hidden ? 0 : 1; };
  const shut = () => { if (full.hidden) return; full.hidden = true; full.textContent = ''; set(); };
  band.addEventListener('click', e => {
    const c = e.target instanceof Element && e.target.closest('.quote.cut');
    if (!c) return;
    const copy = c.cloneNode(true), x = el('button', 'quote-x', '×');
    copy.className = 'quote whole'; copy.removeAttribute('aria-hidden');
    copy.querySelector('.quote-more').remove();
    const b = copy.querySelector('blockquote'); b.style.webkitLineClamp = 'unset'; b.style.display = 'block'; b.style.maxHeight = '';
    x.type = 'button'; x.setAttribute('aria-label', 'Close the review');
    copy.append(x);
    full.append(copy); full.hidden = false;
    set(); x.focus();
  });
  full.addEventListener('click', e => { if (e.target === full || (e.target instanceof Element && e.target.closest('.quote-x'))) shut(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });

  // ---------- start ----------
  build();
  let again;
  addEventListener('resize', () => { clearTimeout(again); again = setTimeout(() => { if ((phone.matches && list.length >= 4) !== two) build(); else { size(); fit(); if (reduced) draw(0); } }, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);      // the text reflows when the site's own typeface arrives
  if (reduced) {                                       // nothing moves by itself: the rows scroll sideways by hand
    band.classList.add('still');
    band.addEventListener('scroll', () => { canvas.style.transform = `translateX(${band.scrollLeft}px)`; }, { passive: true });
    return;
  }
  // the rolling holds while a pointer rests on the cards or a finger is on them
  band.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { held = true; set(); } });
  band.addEventListener('pointerleave', () => { held = false; set(); });
  band.addEventListener('touchstart', () => { held = true; set(); }, { passive: true });
  band.addEventListener('touchend', () => { setTimeout(() => { held = false; set(); }, 900); }, { passive: true });
  let raf = 0;
  new IntersectionObserver(es => {
    seen = es[es.length - 1].isIntersecting;
    if (seen && !raf) raf = requestAnimationFrame(tick);
  }).observe(band);
  window.__reviews = { get state() { return { rows: rows.length, cards: rows.map(r => r.track.children.length), offs: rows.map(r => +r.off.toFixed(1)), speed: +speed.toFixed(2), seen,
    cut: rows.map(r => [...r.track.children].filter(c => !c.hasAttribute('aria-hidden') && c.classList.contains('cut')).length) }; } };   // for checking from the console
}

if (box) fetch('data/reviews.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
  box.querySelector('.reviews-num b').textContent = d.rating;
  box.querySelector('.reviews-count').textContent = `from ${d.count} reviews on Google, ${d.asOf}`;
  box.querySelector('.reviews-link').href = d.url;
  box.hidden = false;
  let list = (d.quotes || []).filter(q => q.text && q.text.trim());
  if (!list.length && params.has('demo')) list = DEMO;
  if (!list.length) return;
  const band = box.querySelector('.reviews-band');
  band.hidden = false;
  roll(band, list);
}).catch(() => { /* no file: the section stays hidden */ });
