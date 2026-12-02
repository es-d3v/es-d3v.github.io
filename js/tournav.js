// Caffeine Villas — the bottom nav on a home's own page: Home (the main page) on the left, the three homes behind the
// button in the middle, the photo gallery on the right. It comes up once the film has been scrolled past, so it never
// sits on top of the film's own buttons.
const dock = document.getElementById('dock');
if (dock) {
  const mid = dock.querySelector('.dock-mid'), homes = dock.querySelector('.dock-homes');
  const shade = Object.assign(document.createElement('div'), { className: 'dock-shade' });
  document.body.append(shade);
  const open = on => { mid.classList.toggle('open', on); shade.classList.toggle('on', on); homes.setAttribute('aria-expanded', on); };
  homes.addEventListener('click', e => { e.preventDefault(); open(!mid.classList.contains('open')); });
  homes.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); homes.click(); } });
  shade.addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mid.classList.contains('open')) { open(false); homes.focus(); } });
  dock.querySelector('.dock-gal').addEventListener('click', () => {
    open(false);
    const b = document.querySelector('.gal-open');
    if (b && !b.hidden) b.click();                                              // the full gallery
    else document.getElementById('details').scrollIntoView();                  // no photo folders: the photos on the page
  });
  const film = document.querySelector('.film');
  const show = on => { dock.classList.toggle('on', on); if (!on) open(false); };
  if (film && 'IntersectionObserver' in window) new IntersectionObserver(es => show(es[es.length - 1].intersectionRatio < .5), { threshold: [0, .5, 1] }).observe(film);
  else show(true);
}
