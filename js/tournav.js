// Caffeine Villas — the bottom nav on a home's own page: Home (the main page) on the left, the three homes behind the
// button in the middle, the photo gallery on the right. It stays fully out of sight while the home's icon turns into
// its photo, and comes up once that has finished (or the film has been started) and the page has moved a little:
// far enough that the cream "Rooms, beds…" line under the film has risen clear of it (about 104 px), so its round
// middle button never sits on that line or on the film's own bar. Never less than SHOW_AT px.
// It listens to the window's own scroll event: js/smooth.js moves the real window, so this hears every move.

// around.html uses it too, with the main page's five items: there is no film and no gallery, and data-show-at="0" on
// the nav brings it up at once.
const dock = document.getElementById('dock');
if (dock) {
  const SHOW_AT = dock.dataset.showAt ? +dock.dataset.showAt : 64;           // px of scroll: the least the page must have moved
  const CLEAR = 104;            // px from the bottom of the window the nav takes up, its middle button included
  const mid = dock.querySelector('.dock-mid'), homes = dock.querySelector('.dock-homes');
  const shade = Object.assign(document.createElement('div'), { className: 'dock-shade' });
  document.body.append(shade);
  const open = on => { mid.classList.toggle('open', on); shade.classList.toggle('on', on); homes.setAttribute('aria-expanded', on); };
  homes.addEventListener('click', e => { e.preventDefault(); open(!mid.classList.contains('open')); });
  homes.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); homes.click(); } });
  shade.addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mid.classList.contains('open')) { open(false); homes.focus(); } });
  dock.querySelector('.dock-gal')?.addEventListener('click', () => {
    open(false);
    const b = document.querySelector('.gal-open');
    if (b && !b.hidden) b.click();                                              // the full gallery
    else document.getElementById('details').scrollIntoView();                  // no photo folders: the photos on the page
  });

  const film = document.querySelector('.film'), peek = document.querySelector('.peek');
  let at = SHOW_AT, shown = null;
  // where the nav may come up: once the peek line under the film (or the film itself) has risen CLEAR px above the
  // window's bottom, and never before SHOW_AT
  const measure = () => {
    const el = peek || film;
    at = el ? Math.max(SHOW_AT, Math.ceil(el.getBoundingClientRect().bottom + scrollY - (innerHeight - CLEAR))) : SHOW_AT;
    update();
  };
  function update() {
    const intro = film && !film.classList.contains('done') && !film.classList.contains('started');   // the icon is still turning into the photo
    const on = !document.body.classList.contains('loading') && !intro && scrollY >= at;
    if (on === shown) return;
    shown = on; dock.classList.toggle('on', on); if (!on) open(false);
  }
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  // the loader leaving and the intro ending change only classes, so watch those
  const watch = new MutationObserver(update);
  watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (film) watch.observe(film, { attributes: true, attributeFilter: ['class'] });
  measure();
}
