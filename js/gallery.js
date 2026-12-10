// Caffeine Villas — a home's full photo gallery. It is driven by folders, not by the page:
//   gallery/<home>/<category>/<photo>            this home's photos
//   gallery/shared/<category>/<photo>            the pool, the kitchen and the grounds, shown for every home
//   gallery/<home>/_thumbs/<category>--<photo>   an optional small copy for the grid
// A photo added to or removed from a folder in the repository shows up here with no change to any page: the list of
// files is read from GitHub when the site is live (the repository is named in <meta name="gallery-source">), with
// gallery/index.json as the saved list to show at once and to fall back on. A photo's file name is its caption.
// It opens from any .gal-open button on the page (a home page has one above its photos and a larger one below them).
const root = document.getElementById('gallery'), openers = [...document.querySelectorAll('.gal-open')];
if (root && openers.length) {
  let opener = openers[0];                           // the button that last opened it, which gets the focus back
  const home = root.dataset.home, MAX = 100;
  const CATS = [['exterior', 'Exterior'], ['living', 'Living spaces'], ['bedrooms', 'Bedrooms'], ['bathrooms', 'Bathrooms'], ['dining', 'Kitchen and dining'], ['outdoors', 'Outdoors'], ['pool', 'Pool']];
  const order = c => { const i = CATS.findIndex(x => x[0] === c); return i < 0 ? CATS.length : i; };          // a folder not in the list goes last
  const label = c => (CATS.find(x => x[0] === c) || [c, c.charAt(0).toUpperCase() + c.slice(1).replace(/[-_]+/g, ' ')])[1];
  const url = p => p.split('/').map(encodeURIComponent).join('/');
  function caption(file) {
    const name = file.replace(/\.[^.]+$/, '');
    if (/^(img|dsc|dscn|pxl|one|jan|dji|mvimg|whatsapp|screenshot|photo|image)?[-_ ]*\d{3,}/i.test(name)) return '';   // a camera's own name says nothing
    const words = name.replace(/^\d+[-_ ]*/, '').replace(/[-_]+/g, ' ').trim();
    return words && words.charAt(0).toUpperCase() + words.slice(1);
  }
  function parse(paths) {
    const thumbs = new Set(), list = [];
    for (const p of paths) {
      const m = /^gallery\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(p);
      if (!m || !/\.(jpe?g|png|webp|avif)$/i.test(m[3]) || (m[1] !== home && m[1] !== 'shared')) continue;
      if (m[2] === '_thumbs') thumbs.add(`${m[1]}/${m[3].replace('--', '/')}`);
      else list.push({ owner: m[1], cat: m[2].toLowerCase(), file: m[3], key: `${m[1]}/${m[2]}/${m[3]}` });
    }
    list.sort((a, b) => order(a.cat) - order(b.cat) || a.cat.localeCompare(b.cat) || (a.owner === 'shared') - (b.owner === 'shared') || a.file.localeCompare(b.file, undefined, { numeric: true }));
    return list.slice(0, MAX).map(x => ({ ...x, src: url(`gallery/${x.key}`), thumb: url(thumbs.has(x.key) ? `gallery/${x.owner}/_thumbs/${x.cat}--${x.file}` : `gallery/${x.key}`), cap: caption(x.file) }));
  }

  // ---------- the list of photos ----------
  const source = (document.querySelector('meta[name="gallery-source"]') || {}).content;      // "owner/repo@branch" on the live site
  async function saved() { const r = await fetch('gallery/index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('no saved list'); return (await r.json()).paths; }
  async function live() {
    if (!source) throw new Error('not live');
    try { const c = JSON.parse(sessionStorage.getItem('gal-list') || 'null'); if (c && c.source === source) return c.paths; } catch (e) { /* storage blocked */ }
    const [repo, branch] = source.split('@');
    const r = await fetch(`https://api.github.com/repos/${repo}/git/trees/${branch}?recursive=1`);
    if (!r.ok) throw new Error('GitHub did not answer');
    const paths = (await r.json()).tree.filter(e => e.type === 'blob' && e.path.startsWith('gallery/')).map(e => e.path);
    if (!paths.length) throw new Error('no gallery in that repository');      // keep the saved list rather than show nothing
    try { sessionStorage.setItem('gal-list', JSON.stringify({ source, paths })); } catch (e) { /* storage blocked */ }
    return paths;
  }
  let items = [], sig = '';
  function take(paths) {
    const next = parse(paths), s = next.map(x => x.key + x.thumb).join('|');
    if (s === sig) return;
    sig = s; items = next;
    for (const b of openers) { b.querySelector('.gal-n').textContent = items.length ? ` · ${items.length} photos` : ''; b.hidden = !items.length; }
    if (built) render();
  }
  saved().then(take).catch(() => {}).then(() => live()).then(take).catch(() => {});

  // ---------- the page: a bar with the categories, then the photos category by category ----------
  let built = false, head, body, view, vimg, vcap, vcount, at = 0, io = null;
  function build() {
    built = true;
    root.innerHTML = `<div class="gal-head"><div class="gal-top"><p class="gal-title">${root.dataset.name} <span>gallery</span></p>
      <button type="button" class="gal-x" aria-label="Close the gallery">&#215;</button></div><div class="gal-tabs"></div></div><div class="gal-body"></div>
      <div class="gal-view" hidden><p class="gal-count"></p><button type="button" class="gal-x gal-vx" aria-label="Back to the photos">&#215;</button>
      <button type="button" class="gal-arrow gal-prev" aria-label="Previous photo">&#8592;</button><img alt=""><button type="button" class="gal-arrow gal-next" aria-label="Next photo">&#8594;</button>
      <p class="gal-cap"></p></div>`;
    head = root.querySelector('.gal-tabs'); body = root.querySelector('.gal-body'); view = root.querySelector('.gal-view');
    vimg = view.querySelector('img'); vcap = view.querySelector('.gal-cap'); vcount = view.querySelector('.gal-count');
    root.querySelector('.gal-top .gal-x').addEventListener('click', () => history.back());
    view.querySelector('.gal-vx').addEventListener('click', () => show(-1));
    view.querySelector('.gal-prev').addEventListener('click', () => step(-1));
    view.querySelector('.gal-next').addEventListener('click', () => step(1));
    let down = null;                                   // a swipe left or right moves through the photos
    view.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    view.addEventListener('pointerup', e => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (e.target === view) show(-1);            // a tap on the dark around the photo goes back
    });
    render();
  }
  function render() {
    const cats = [...new Set(items.map(x => x.cat))];
    head.innerHTML = cats.map(c => `<button type="button" class="gal-tab" data-cat="${c}">${label(c)} <i>${items.filter(x => x.cat === c).length}</i></button>`).join('');
    body.innerHTML = cats.map(c => `<section class="gal-sec" data-cat="${c}"><h3>${label(c)}</h3><div class="gal-grid">` +
      items.map((x, i) => (x.cat === c ? `<button type="button" class="gal-tile" data-i="${i}" aria-label="${x.cap || label(c)}: open"><img src="${x.thumb}" alt="${x.cap}" loading="lazy" decoding="async"></button>` : '')).join('') +
      '</div></section>').join('');
    for (const img of body.querySelectorAll('img')) img.addEventListener('error', () => {      // listed but gone (just removed, or not yet published)
      const tile = img.closest('.gal-tile');
      items[+tile.dataset.i].gone = true; tile.remove();
    });
    head.onclick = e => { const t = e.target.closest('.gal-tab'); if (t) body.querySelector(`.gal-sec[data-cat="${t.dataset.cat}"]`).scrollIntoView({ block: 'start' }); };
    body.onclick = e => { const t = e.target.closest('.gal-tile'); if (t) show(+t.dataset.i); };
    if (io) io.disconnect();
    io = new IntersectionObserver(es => {              // the tab of the category now on screen is marked
      for (const e of es) if (e.isIntersecting) for (const t of head.children) {
        const on = t.dataset.cat === e.target.dataset.cat;
        t.classList.toggle('now', on);
        if (on) t.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    }, { root, rootMargin: '-25% 0px -70% 0px' });
    body.querySelectorAll('.gal-sec').forEach(s => io.observe(s));
  }

  // ---------- one photo at a time ----------
  function show(i) {
    if (i < 0) { view.hidden = true; return; }
    at = i;
    const x = items[i], live = items.filter(y => !y.gone);
    vimg.src = x.src; vimg.alt = x.cap;
    vcap.textContent = [label(x.cat), x.cap].filter((v, k, a) => v && a.indexOf(v) === k).join(' · ');
    vcount.textContent = `${live.indexOf(x) + 1} / ${live.length}`;
    view.hidden = false;
    const n = next(1); if (n !== i) new Image().src = items[n].src;                               // have the next one ready
  }
  function next(d) { let i = at; do { i = (i + d + items.length) % items.length; } while (items[i].gone && i !== at); return i; }
  const step = d => show(next(d));

  // ---------- opening and closing (the Back button closes it) ----------
  const isOpen = () => !root.hidden;
  function open() {
    if (!built) build();
    root.hidden = false;
    document.documentElement.classList.add('gal-on');
    if (window.__film) window.__film.sync();           // the film stops while the gallery covers it
    root.scrollTop = 0;
    root.querySelector('.gal-top .gal-x').focus();
  }
  function close() {
    root.hidden = true; if (view) view.hidden = true;
    document.documentElement.classList.remove('gal-on');
    if (window.__film) window.__film.sync();
    opener.focus();
  }
  for (const b of openers) b.addEventListener('click', () => { opener = b; history.pushState({ gallery: true }, '', '#gallery'); open(); });
  addEventListener('popstate', () => { if (location.hash === '#gallery') open(); else if (isOpen()) close(); });
  addEventListener('keydown', e => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { if (!view.hidden) show(-1); else history.back(); }
    else if (!view.hidden && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  if (location.hash === '#gallery') saved().then(take).catch(() => {}).then(open);
  window.__gallery = { get state() { return { open: isOpen(), n: items.length, cats: [...new Set(items.map(x => x.cat))], viewing: view && !view.hidden ? at : -1 }; } };   // for checking from the console
}
