// Caffeine Villas — Around Wayanad: the compass and its list of places, on the main page and on around.html.
//
// Both pages: a row and its pin light up together (hover with a mouse, a tap or a click). A tap on the compass picks
// the pin nearest to it (within PICK px), not the one under the finger: the pins are small and some sit almost on top
// of each other (9 and 10, 16 and 17), so the nearest centre is the fairest choice.
//
// Main page, narrow screens (the single-column layout, up to 900 px): the compass is the control. One place card sits
// under it: a number tapped on the compass shows its place, the card's arrows (or a swipe on it, or the arrow keys)
// walk 1 to 17. Under the card, a pill for each direction: a tap lights that direction on the compass (its pins large,
// the rest dimmed) and shows its first place; a second tap, or All, clears it. The full list is hidden then (it is on
// around.html), and "Getting here" folds shut. Without scripts, and on a wide screen, the full list is what shows.
//
// around.html: a switch between filtering by direction and by type, the chips of the chosen one under it; a chip
// filters the list and lights its pins. A pin brings its row into view below the compass, which is pinned on a phone.
import { smooth } from './smooth.js';

const sec = document.querySelector('.around');
const svg = sec && sec.querySelector('.compass');
if (svg) {
  const $$ = (s, r = sec) => [...r.querySelectorAll(s)];
  const reduced = () => document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PICK = 26;                                             // CSS px: how far from a pin's centre a tap still picks it
  const pins = new Map($$('.pin', svg).map(p => [p.dataset.i, p]));
  const rows = new Map($$('.places li[data-i]').map(r => [r.dataset.i, r]));
  const order = [...rows.keys()];                              // '1' .. '17'
  const here = svg.querySelector('.here');
  const pickBox = sec.querySelector('.around-pick');           // main page: the card and the pills
  const filter = sec.querySelector('.around-filter');          // around.html: the switch and the chips

  // draw a pin over the others (but under the house in the middle), so an enlarged pin is never covered by a neighbour
  const raise = i => { const p = pins.get(i); if (p && p.nextElementSibling !== here) svg.insertBefore(p, here); };
  // light one place (its row, its pin and its spoke) and draw its pin on top, or light none
  const lit = i => { $$('[data-i]').forEach(el => el.classList.toggle('on', el.dataset.i === i)); if (i) raise(i); };
  // light a group on the compass: the pins and spokes whose area (or kind) is v; null for none
  const focus = (key, v) => {
    svg.classList.toggle('focus', v != null && v !== '');
    for (const el of $$('[data-area]', svg)) el.classList.toggle('lit', v != null && v !== '' && el.dataset[key] === v);
  };

  // the pin nearest to a pointer event, within PICK px
  function nearest(e) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    let best = null, bd = PICK / Math.hypot(m.a, m.b);         // PICK in the drawing's own units
    for (const [i, p] of pins) {
      const d = Math.hypot(+p.dataset.x - pt.x, +p.dataset.y - pt.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  let onPin = () => {};                                        // what a picked pin does: set below, per page and per layout
  svg.addEventListener('click', e => { const i = nearest(e); if (i) onPin(i); });

  // hover with a mouse: a row and its pin together (not while the card is the control: the card shows the choice)
  const card = () => pickBox && !pickBox.hidden;
  for (const el of [...pins.values(), ...rows.values()]) {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !card()) lit(el.dataset.i); });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !card()) lit(null); });
  }
  for (const r of rows.values()) r.addEventListener('click', () => { if (!card()) lit(r.dataset.i); });
  // the keyboard: the rows take focus (the compass is a picture of the list), and a focused row lights its pin
  for (const r of rows.values()) r.addEventListener('focus', () => { if (!card()) lit(r.dataset.i); });
  const keys = on => { for (const r of rows.values()) on ? r.tabIndex = 0 : r.removeAttribute('tabindex'); };

  // bring a row into view (only when it is not already in view), below whatever is pinned over the top of the list
  // the line on screen below which the list is in view: under the pinned compass (around.html on a phone), else null
  const under = () => {
    const map = sec.querySelector('.around-map'), cs = getComputedStyle(map);
    return cs.position === 'sticky' && innerWidth <= 900 ? parseFloat(cs.top) + map.offsetHeight + 12 : null;
  };
  function show(row) {
    const pinned = under(), top = pinned ?? innerHeight * .3;
    const r = row.getBoundingClientRect();
    if (r.top < (pinned ?? 0) || r.bottom > innerHeight - 90) smooth.scrollTo(row, { offset: -top, immediate: reduced() });
  }
  // a picked pin: its row lit, brought into view and given the focus (so Tab goes on from there)
  const toRow = i => { const row = rows.get(i); lit(i); show(row); row.focus({ preventScroll: true }); };

  // ---------- the main page: the card under the compass on a phone ----------
  if (pickBox) {
    const body = pickBox.querySelector('.pc-body'), cardEl = pickBox.querySelector('.pcard');
    const [prev, next] = pickBox.querySelectorAll('.pc-btn');
    const pills = [...pickBox.querySelectorAll('.pill')];
    const fold = sec.querySelector('.arrive');
    const narrow = matchMedia('(max-width: 900px)');
    const areaOf = i => rows.get(i).dataset.area;
    let sel = order[0], group = null;                          // the place on the card; the direction lit (null: none)

    // a place's words, read from its row in the list (the one place they are written, and edited in the site admin)
    const words = i => {
      const r = rows.get(i), name = r.querySelector('.pl-name'), d = r.querySelector('.pl-d');
      const h = r.closest('.area').querySelector('h3'), way = h.querySelector('b').textContent;
      return { name: name.firstChild.textContent.trim(), note: name.querySelector('small').textContent, km: d.querySelector('b').textContent,
               time: d.querySelector('small').textContent, area: `${way} · ${h.textContent.slice(way.length).trim()}` };
    };
    function render(dir = 0) {
      const w = words(sel), k = order.indexOf(sel);
      body.querySelector('.pl-n').textContent = sel;
      body.querySelector('.pc-area').textContent = w.area;
      body.querySelector('.pc-name span').textContent = w.name;
      body.querySelector('.pc-name small').textContent = w.note;
      body.querySelector('.pc-d b').textContent = w.km;
      body.querySelector('.pc-d small').textContent = w.time;
      for (const [b, j] of [[prev, k - 1], [next, k + 1]]) {
        const to = order[j];
        b.disabled = !to;
        b.querySelector('span').textContent = to ? `${to} ${words(to).name}` : '';
        b.setAttribute('aria-label', to ? `${b === prev ? 'Previous' : 'Next'} place: ${to}, ${words(to).name}` : (b === prev ? 'No previous place' : 'No next place'));
      }
      // an arrow walked to the end turns off: the focus it had goes to the card, not lost on a disabled button
      if (document.activeElement === prev && prev.disabled || document.activeElement === next && next.disabled) cardEl.focus({ preventScroll: true });
      for (const p of pills) p.setAttribute('aria-pressed', String((p.dataset.area || null) === group));
      focus('area', group);
      lit(sel);
      // the card slides in from the side it was walked to (not with reduced motion)
      body.classList.remove('from-l', 'from-r');
      if (dir && !reduced()) { void body.offsetWidth; body.classList.add(dir > 0 ? 'from-r' : 'from-l'); }
    }
    const choose = (i, dir) => { sel = i; render(dir); };
    const step = d => { const to = order[order.indexOf(sel) + d]; if (to) { if (group) group = areaOf(to); choose(to, d); } };

    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    cardEl.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
    // a swipe across the card walks it; an up-and-down move is left to the page (touch-action: pan-y in css)
    let start = null;
    cardEl.addEventListener('pointerdown', e => { if (!e.target.closest('button')) start = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    cardEl.addEventListener('pointerup', e => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    });
    cardEl.addEventListener('pointercancel', () => { start = null; });

    for (const p of pills) p.addEventListener('click', () => {
      const a = p.dataset.area || null;
      if (!a || a === group) { group = null; render(); return; }             // All, or the lit one again: clear
      group = a;
      const first = order.find(i => areaOf(i) === a), d = order.indexOf(first) - order.indexOf(sel);
      choose(first, Math.sign(d));
    });

    // the layout: the card on a narrow screen, today's list beside the compass on a wide one
    let was = null;
    const layout = () => {
      const on = narrow.matches;
      if (on === was) return;
      was = on;
      // the section changes height: if the reader is further down the page (a link to #contact, say), keep what they
      // see where it is
      const ref = sec.nextElementSibling, past = ref && sec.getBoundingClientRect().bottom <= 0, at = past && ref.getBoundingClientRect().top;
      sec.classList.toggle('picker', on);
      pickBox.hidden = !on;
      keys(!on);
      if (fold) fold.open = !on;
      if (on) render();
      else { group = null; focus('area', null); lit(null); }
      if (past) { const d = ref.getBoundingClientRect().top - at; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' }); }
    };
    narrow.addEventListener('change', layout);
    layout();
    // A link to this section or one further down (#around, #contact: the way back from around.html): the page goes
    // there while it is still settling, and the page above it can change height after that (this section shortens,
    // the reviews come in). For the first few seconds, until the reader moves, the page goes back to the linked section
    // each time the page's height changes.
    const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    const below = to && (to === sec || (sec.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING && !sec.contains(to)));
    if (below && 'ResizeObserver' in window) {
      const page = document.body;
      let h = page.offsetHeight;
      const watch = new ResizeObserver(() => {
        if (page.offsetHeight === h) return;
        h = page.offsetHeight;
        if (Math.abs(to.getBoundingClientRect().top) > 2) smooth.scrollTo(to, { immediate: true });
      });
      const stop = () => watch.disconnect();
      watch.observe(page);
      setTimeout(stop, 4000);
      for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(t, stop, { once: true, passive: true });
    }

    onPin = i => {
      if (card()) {
        const d = order.indexOf(i) - order.indexOf(sel);
        group = areaOf(i);
        choose(i, Math.sign(d));
      } else toRow(i);
    };
  }

  // ---------- around.html: the filter ----------
  if (filter) {
    filter.hidden = false;
    const modes = [...filter.querySelectorAll('.switch button')];
    const groups = [...filter.querySelectorAll('.chips')];
    const fold = sec.querySelector('.arrive');
    let mode = 'area', v = '';

    function apply() {
      for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      for (const g of groups) {
        g.hidden = g.dataset.mode !== mode;
        for (const c of g.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(g.dataset.mode === mode && c.dataset.v === v));
      }
      for (const r of rows.values()) r.hidden = !!v && r.dataset[mode] !== v;
      for (const a of $$('.area')) a.hidden = !a.querySelector('li[data-i]:not([hidden])');
      if (fold) fold.hidden = !!v;                                 // the ways in show with All
      focus(mode, v || null);
    }
    // after a change the list is shorter or longer: if the reader was down in it, take them back to its start
    const toList = () => {
      const list = sec.querySelector('.around-list'), top = under() ?? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) + 20;
      if (list.getBoundingClientRect().top < top) smooth.scrollTo(list, { offset: -top, immediate: reduced() });
    };
    for (const b of modes) b.addEventListener('click', () => { if (b.dataset.mode !== mode) { mode = b.dataset.mode; v = ''; apply(); toList(); } });
    for (const g of groups) for (const c of g.querySelectorAll('.chip')) c.addEventListener('click', () => {
      v = c.dataset.v === v ? '' : c.dataset.v;                    // a second tap on a chip clears it
      apply(); toList();
      // a chip half out of its row (a phone's row scrolls sideways) is brought into it
      const gr = g.getBoundingClientRect(), cr = c.getBoundingClientRect();
      if (cr.left < gr.left || cr.right > gr.right) g.scrollBy({ left: cr.left - gr.left - (gr.width - cr.width) / 2, behavior: reduced() ? 'auto' : 'smooth' });
    });
    apply();

    onPin = i => {
      const row = rows.get(i);
      if (row.hidden) { v = ''; apply(); }                         // its row is filtered out: show everything again
      toRow(i);
    };
  } else if (!pickBox) {
    onPin = toRow;
  }
  if (!pickBox) keys(true);
}
