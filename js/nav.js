// Caffeine Villas — the bottom nav. Home, Amenities, the three homes (behind the button in the middle), Around, Contact.
// A place within three screens is reached with a glide; a place farther off with an instant jump behind a brief green
// veil, so the page does not stream past. The three homes in the picker are links to their own pages.
// Nothing here runs per frame: the nav listens to the page's scroll through js/smooth.js.
import smooth from './smooth.js';

const dock = document.getElementById('dock');
if (dock) {
  const root = document.documentElement, body = document.body;
  const reduced = root.classList.contains('rm') || new URLSearchParams(location.search).has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mid = dock.querySelector('.dock-mid'), homes = dock.querySelector('.dock-homes');
  const items = [...dock.querySelectorAll('.dock-i')];
  const veil = Object.assign(document.createElement('div'), { className: 'jump-veil' });
  const shade = Object.assign(document.createElement('div'), { className: 'dock-shade' });
  body.append(veil, shade);

  function go(hash) {
    const el = hash === '#top' ? null : document.getElementById(hash.slice(1));
    if (hash !== '#top' && !el) return false;
    const to = el || 'top', far = Math.abs((el ? smooth.topOf(el) : 0) - smooth.y) > 3 * innerHeight;
    history.replaceState(null, '', hash === '#top' ? location.pathname + location.search : hash);
    if (reduced) smooth.scrollTo(to, { immediate: true });
    else if (!far) smooth.scrollTo(to);
    else {
      veil.classList.add('on');
      setTimeout(() => { smooth.scrollTo(to, { immediate: true }); setTimeout(() => veil.classList.remove('on'), 60); }, 230);
    }
    return true;
  }

  const open = on => {
    mid.classList.toggle('open', on); shade.classList.toggle('on', on);
    homes.setAttribute('aria-expanded', on);
  };
  shade.addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mid.classList.contains('open')) { open(false); homes.focus(); } });
  homes.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); homes.click(); } });   // it is a link that acts as a button
  // a home in the picker is a plain link to its page; choosing one closes the picker
  dock.querySelectorAll('.pick').forEach(a => a.addEventListener('click', () => open(false)));

  // every link to a place on this page goes through go(): the nav, the logo in the header, the links in the text
  document.addEventListener('click', e => {
    const a = e.target instanceof Element && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    if (a === homes) { e.preventDefault(); open(!mid.classList.contains('open')); return; }
    if (go(a.getAttribute('href'))) { e.preventDefault(); open(false); }
  });

  // Where each nav item's part of the page starts, measured once and again whenever the page changes size.
  const place = a => { const id = a.getAttribute('href').slice(1); return id === 'top' ? null : document.getElementById(id); };
  const marks = [[items[0], null], [homes, document.getElementById('homes')], ...items.slice(1).map(a => [a, place(a)])];
  let tops = [];
  const measure = () => { tops = marks.map(([a, el]) => [a, a === items[0] ? 0 : el ? smooth.topOf(el) : Infinity]); update(); };

  // The nav comes up once the opening has finished and the page has moved a quarter of a screen off it (with reduced
  // motion, as soon as the opening has finished), and marks the part of the page in view.
  let shown = false, now = null;
  function update() {
    const y = smooth.y;
    const on = body.classList.contains('opened') && (reduced || y > innerHeight * .25);
    if (on !== shown) { shown = on; dock.classList.toggle('on', on); if (!on) open(false); }
    let at = tops.length ? tops[0][0] : null;
    for (const [a, top] of tops) if (top <= y + innerHeight * .4) at = a;
    if (at !== now) { now = at; for (const [a] of marks) a.classList.toggle('now', a === at); }
  }
  smooth.on(update);
  document.addEventListener('cv:opened', update);
  addEventListener('resize', measure);
  addEventListener('load', measure);
  new ResizeObserver(measure).observe(body);
  measure();                                         // the opening may already have finished (a second visit, a link to a section)
}
