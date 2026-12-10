// Caffeine Villas — a home's film. The page opens with the loader (js/loader.js) and the home's icon turning into its
// photo (js/properties.js); a button there shows the film downloading and then starts it. The film plays through the
// home by itself. The buttons at the bottom are its parts:
// a tap goes to that part and stays on it (it repeats) with the details of that part over the picture, until
// "Continue the film". A drag along the bar moves through the film. The page itself scrolls as usual.
//   ?at=3   open on the third part (no intro)      ?t=12.5   open paused at that second (no intro)      ?rm=1   reduced motion
const params = new URLSearchParams(location.search);
const reduced = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const film = document.querySelector('.film');
if (film) {
  const video = film.querySelector('video'), chs = $$('.ch', film), segs = $$('.seg', film), track = film.querySelector('.film-track');
  const playBtn = film.querySelector('.film-play'), shotEl = film.querySelector('.film-shot'), glow = film.querySelector('.film-glow');
  const parts = chs.map(c => ({ start: +c.dataset.start, end: +c.dataset.end })), n = parts.length, total = parts[n - 1].end;
  const shots = film.dataset.shots.split(';').map(s => { const [t, label] = s.split('|'); return { t: +t, label }; });
  const wide = matchMedia('(min-width: 900px) and (orientation: landscape)');
  const ctx = glow.getContext('2d');
  video.controls = false; video.muted = true;                                   // the browser's own controls are only for a page without scripts

  const startBtn = film.querySelector('.film-start'), startText = startBtn.querySelector('span'), startFill = startBtn.querySelector('i');
  const direct = params.has('at') || params.has('t');   // opened on a point of the film: no intro, the film streams

  let started = false;                         // the visitor has pressed Start (or the page was opened on a point of the film)
  let ready = false;                           // the film has been downloaded, or streaming it is the fallback
  let wanted = false;                          // the visitor wants the film playing
  let held = null;                             // the part being repeated, or null while the film runs through
  let visible = true, scrubbing = false, scrubT = 0, everPlayed = false, broken = false;
  let shown = -1, shotShown = -1, frames = 0, lastDrag = 0;

  const partAt = t => { let i = 0; for (let k = 1; k < n; k++) if (t >= parts[k].start - .001) i = k; return i; };
  const ended = () => film.classList.contains('ended');

  // play or pause to match what the visitor wants and whether the film is on screen
  function sync() {
    kick();
    film.classList.toggle('paused', !wanted);
    playBtn.setAttribute('aria-label', wanted ? 'Pause the film' : 'Play the film');
    if (broken) return;
    if (!started) { video.pause(); return; }
    if (wanted && !document.documentElement.classList.contains('gal-on') && visible && !scrubbing && !document.hidden && !ended()) {
      const p = video.play();
      if (p) p.catch(e => { if (e.name === 'NotAllowedError' && !everPlayed) { wanted = false; film.classList.add('waiting', 'paused'); } });   // the browser will not start it unasked
    } else video.pause();
  }
  function seek(t) {
    film.classList.remove('ended');
    if (!broken) video.currentTime = clamp(t, 0, total - .04);
    kick();
  }
  function hold(i, fromStart = true) {                                           // go to a part and stay on it
    held = clamp(i, 0, n - 1);
    film.classList.add('held');
    if (fromStart || ended()) seek(parts[held].start);
    wanted = true; sync();
  }
  function release() {                                                           // carry on through the film
    held = null;
    film.classList.remove('held');
    wanted = true; sync();
  }

  // ---------- the clock: everything on screen follows the film's own time ----------
  // It runs only while the film's time is moving (playing, being dragged, a jump landing). Anything that can change
  // what is shown calls kick(), which gives at least one frame; a paused, ended or off-screen film costs nothing.
  let ticking = 0;
  const moving = () => scrubbing || (!broken && (!video.paused || video.seeking));
  function kick() { if (!ticking) ticking = requestAnimationFrame(tick); }
  function tick() {
    ticking = 0;
    const t = broken ? parts[held ?? 0].start : scrubbing ? scrubT : video.currentTime;
    if (held !== null && !scrubbing && !broken && !video.seeking && (t >= parts[held].end - .05 || t < parts[held].start - .15)) video.currentTime = parts[held].start;
    const i = held ?? partAt(t);
    if (i !== shown) {
      shown = i;
      chs.forEach((c, k) => c.classList.toggle('on', k === i));
      segs.forEach((s, k) => { s.classList.toggle('now', k === i); s.setAttribute('aria-pressed', k === i); });
    }
    segs.forEach((s, k) => {
      const f = k < i ? 1 : k > i ? 0 : clamp((t - parts[k].start) / (parts[k].end - parts[k].start));
      s.firstElementChild.firstElementChild.style.width = (f * 100).toFixed(1) + '%';
    });
    let j = 0;
    for (let k = 1; k < shots.length; k++) if (t >= shots[k].t - .001) j = k;
    if (j !== shotShown) {
      shotShown = j;
      shotEl.textContent = shots[j].label;
      shotEl.classList.remove('swap'); void shotEl.offsetWidth; shotEl.classList.add('swap');
    }
    // on wide screens, a soft glow of the picture behind the frame
    if (wide.matches && !broken && video.readyState >= 2 && (frames++ % 5 === 0 || !moving())) ctx.drawImage(video, 0, 0, glow.width, glow.height);
    if (moving()) kick();
  }
  for (const type of ['play', 'playing', 'pause', 'seeking', 'seeked', 'timeupdate', 'loadeddata']) video.addEventListener(type, kick);
  wide.addEventListener('change', kick);

  video.addEventListener('playing', () => { everPlayed = true; film.classList.remove('waiting'); });
  video.addEventListener('ended', () => {
    if (held !== null) { video.currentTime = parts[held].start; sync(); }
    else { wanted = false; film.classList.add('ended'); sync(); }
  });
  const fail = () => {
    // a phone that cannot play the downloaded copy gets one more try, streaming the film from its address
    if (video.src.startsWith('blob:')) { const t = video.currentTime; video.src = address; if (t) video.currentTime = t; sync(); return; }
    broken = true; film.classList.add('paused'); film.classList.remove('waiting'); };   // no film: the poster stays, the parts still show their details
  video.addEventListener('error', fail);
  video.querySelector('source').addEventListener('error', fail);

  // ---------- controls ----------
  playBtn.addEventListener('click', () => {
    if (ended()) { held = null; film.classList.remove('held'); seek(0); wanted = true; }
    else wanted = !wanted;
    sync();
  });
  film.querySelector('.film-big').addEventListener('click', () => { wanted = true; sync(); });
  video.addEventListener('click', () => { if (!broken && !ended()) { wanted = !wanted; sync(); } });      // a tap on the picture pauses or plays
  film.querySelector('.film-more').addEventListener('click', () => hold(shown, false));
  film.querySelector('.film-go').addEventListener('click', release);
  film.querySelector('.film-again').addEventListener('click', () => { held = null; film.classList.remove('held'); seek(0); wanted = true; sync(); });
  segs.forEach((s, i) => {
    s.addEventListener('click', () => { if (performance.now() - lastDrag > 350) hold(i); });
    s.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d && segs[i + d]) { e.preventDefault(); segs[i + d].focus(); hold(i + d); }
    });
  });
  addEventListener('keydown', e => {
    if (!started || document.documentElement.classList.contains('gal-on') || e.key !== ' ' || (e.target instanceof Element && e.target.closest('a, button, input, [tabindex]')) || scrollY > innerHeight * .5) return;
    e.preventDefault(); playBtn.click();
  });

  // a drag along the bar moves through the whole film; letting go plays on from there
  const timeAt = x => {
    for (let k = 0; k < n; k++) {
      const r = segs[k].getBoundingClientRect();
      if (x <= r.right || k === n - 1) return parts[k].start + clamp((x - r.left) / r.width) * (parts[k].end - parts[k].start);
    }
  };
  let down = null, pending = null;
  const scrubTo = t => { scrubT = clamp(t, 0, total - .04); if (broken) return; if (video.seeking) pending = scrubT; else video.currentTime = scrubT; };
  video.addEventListener('seeked', () => { if (pending !== null && scrubbing) { const t = pending; pending = null; video.currentTime = t; } });
  track.addEventListener('pointerdown', e => { if (!e.button) down = { x: e.clientX, id: e.pointerId, moved: false }; });
  track.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id) return;
    if (!down.moved && Math.abs(e.clientX - down.x) > 8) {
      down.moved = true; scrubbing = true;
      try { track.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
      held = null; film.classList.remove('held', 'ended'); film.classList.add('scrubbing');
      video.pause();
    }
    if (down.moved) { scrubTo(timeAt(e.clientX)); kick(); }
  });
  const drop = () => {
    if (!down) return;
    const moved = down.moved; down = null;
    if (!moved) return;
    scrubbing = false; pending = null; lastDrag = performance.now();
    film.classList.remove('scrubbing');
    if (!broken) video.currentTime = scrubT;
    wanted = true; sync();
  };
  track.addEventListener('pointerup', drop);
  track.addEventListener('pointercancel', drop);

  // the film stops while it is off the screen
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[es.length - 1].intersectionRatio >= .3; sync(); }, { threshold: [0, .3, .6] }).observe(film);
  document.addEventListener('visibilitychange', sync);

  // ---------- the film is downloaded whole first, so that every part can be reached at once ----------
  // The Start button fills as it arrives. If it cannot be fetched, or stops arriving, the button is enabled anyway and
  // the film streams from its address instead.
  const address = video.querySelector('source').src;
  function setReady() {
    if (ready) return;
    ready = true;
    startBtn.classList.add('ready'); startBtn.removeAttribute('aria-disabled');
    startText.textContent = 'Start the tour';
  }
  async function download() {
    let stall = setTimeout(setReady, 12000);
    try {
      const res = await fetch(address);
      if (!res.ok || !res.body) throw new Error('no film');
      const size = +res.headers.get('content-length') || 0, reader = res.body.getReader(), pieces = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces.push(value); got += value.length;
        clearTimeout(stall); stall = setTimeout(setReady, 12000);
        if (size && !ready) {
          const f = Math.min(1, got / size);
          startFill.style.width = (f * 100).toFixed(1) + '%';
          startText.textContent = `Loading the tour ${Math.round(f * 100)}%`;
        }
      }
      if (!started) video.src = URL.createObjectURL(new Blob(pieces, { type: 'video/mp4' }));   // once playing, the stream is left alone
    } catch (e) { /* it will stream */ }
    clearTimeout(stall);
    setReady();
  }
  function begin() {
    if (started || !ready) return;
    started = true;
    film.classList.add('started');
    wanted = true; sync();
  }
  startBtn.addEventListener('click', begin);

  // ---------- start ----------
  if (direct) {
    ready = started = true; film.classList.add('started');
    const at = parseInt(params.get('at'), 10);
    if (at >= 1 && at <= n) { held = at - 1; film.classList.add('held'); seek(parts[held].start); wanted = true; }
    else seek(+params.get('t') || 0);
  } else download();
  sync();
  kick();

  window.__film = { get state() { return { t: +video.currentTime.toFixed(2), part: shown, held, started, ready, wanted, paused: video.paused, ended: ended(), broken, ready: video.readyState, seekable: video.seekable.length ? +video.seekable.end(0).toFixed(2) : 0 }; }, parts, hold, release, sync };   // for checking from the console
}
