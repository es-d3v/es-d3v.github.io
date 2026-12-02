// Caffeine Villas — the bottom nav. Home, Amenities, the three homes (behind the button in the middle), Around, Contact.
// Every jump is instant, behind a brief green veil: a glide would pass the homes on the way and start their
// animations. Choosing a home goes to it and plays its icon turning into its photo from the start.
import { jumpTo } from './lock.js';

const dock = document.getElementById('dock');
if (dock) {
  const reduced = new URLSearchParams(location.search).has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mid = dock.querySelector('.dock-mid'), homes = dock.querySelector('.dock-homes');
  const items = [...dock.querySelectorAll('.dock-i')];
  const veil = Object.assign(document.createElement('div'), { className: 'jump-veil' });
  const shade = Object.assign(document.createElement('div'), { className: 'dock-shade' });
  document.body.append(veil, shade);
  const topOf = el => el.getBoundingClientRect().top + scrollY;

  function go(hash) {
    const el = hash === '#top' ? null : document.getElementById(hash.slice(1));
    if (hash !== '#top' && !el) return false;
    const move = () => {
      if (el && el.dataset.prop && window.__props) window.__props.replay(el.dataset.prop);
      jumpTo(el ? topOf(el) : 0);
      history.replaceState(null, '', hash === '#top' ? location.pathname + location.search : hash);
    };
    if (reduced) { move(); return true; }
    veil.classList.add('on');
    setTimeout(() => { move(); setTimeout(() => veil.classList.remove('on'), 60); }, 230);
    return true;
  }

  const open = on => {
    mid.classList.toggle('open', on); shade.classList.toggle('on', on);
    homes.setAttribute('aria-expanded', on);
  };
  shade.addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mid.classList.contains('open')) { open(false); homes.focus(); } });
  homes.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); homes.click(); } });   // it is a link that acts as a button

  // every link to a place on this page goes through go(): the nav, the picker and the logo in the header
  document.addEventListener('click', e => {
    const a = e.target instanceof Element && e.target.closest('a[href^="#"]');
    if (!a) return;
    if (a === homes) { e.preventDefault(); open(!mid.classList.contains('open')); return; }
    if (go(a.getAttribute('href'))) { e.preventDefault(); open(false); }
  });

  // the nav comes up once the opening has reached the finished logo, and marks where the page is
  const first = document.querySelector('.prop');
  const marks = [[items[0], () => 0], [homes, () => (first ? topOf(first) : Infinity)],
                 ...items.slice(1).map(a => [a, () => { const el = document.getElementById(a.getAttribute('href').slice(1)); return el ? topOf(el) : Infinity; }])];
  let lastY = -1, shown = false;
  (function tick() {
    const cv = window.__cv, on = !document.body.classList.contains('loading') && (reduced || !cv || cv.p >= cv.LOGO_P - .002);
    // once up it stays up: when the opening replays at the top (and holds the page), the nav is the way out
    if (on && !shown) { shown = true; dock.classList.add('on'); }
    if (scrollY !== lastY) {
      lastY = scrollY;
      let now = marks[0][0];
      for (const [el, y] of marks) if (y() <= scrollY + innerHeight * .4) now = el;
      for (const [el] of marks) el.classList.toggle('now', el === now);
    }
    requestAnimationFrame(tick);
  })();
}
