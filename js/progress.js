// Caffeine Villas — real loading progress, and the coffee beans that show it. Shared by the main page (js/main.js)
// and the homes' own pages (js/loader.js).
//   createProgress()  adds up weighted items (fonts, photos, the page itself) into one number, 0..1
//   beanFill(svg)     drops the logo's 105 beans into the house, one for each 1/105 of that number

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const bez = (a, c, b, t) => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

export const VB = { w: 1300, h: 1250 };          // the logo's viewBox
export const MOUTH = { x: 370, y: 388 };         // chimney mouth, viewBox units
export const THROAT = { x: 372, y: 640 };        // where the chimney opens into the house
const DROP_MS = 420;                             // a bean's fall from the chimney mouth to its place
const CREEP_S = 2.5;                             // a pending item creeps towards 60% of its weight with this time constant

// Weighted progress. Each item is worth `weight`; `raw` is the weighted mean of how far each has come.
//   add(weight, promise)   a thing with no measurable middle: done when the promise settles, either way. Until then
//                          it creeps towards 60% of its weight, so the beans keep coming on a slow connection.
//   stream(weight, url)    fetches the file itself and counts the bytes received against Content-Length. Resolves to
//                          a blob: URL of the file (to the plain URL if the fetch failed). Nothing that is streamed
//                          may also be in the markup or preloaded: one request per file.
//   raw                    0..1, never goes down
//   complete               every item is done, or `timeout` ms have passed (then raw is 1 as well)
export function createProgress({ timeout = 8000 } = {}) {
  const t0 = performance.now(), items = [];
  let best = 0;
  const item = weight => { const it = { w: weight, done: false, got: null, t: performance.now() }; items.push(it); return it; };
  const timedOut = () => performance.now() - t0 >= timeout;
  return {
    add(weight, promise) {
      const it = item(weight), end = () => { it.done = true; };
      Promise.resolve(promise).then(end, end);
    },
    async stream(weight, url) {
      const it = item(weight);
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        const total = +res.headers.get('Content-Length'), type = res.headers.get('Content-Type') || '';
        if (!total || !res.body || !res.body.getReader) return URL.createObjectURL(await res.blob());   // no byte count: all or nothing
        const reader = res.body.getReader(), chunks = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value); got += value.length; it.got = clamp(got / total);
        }
        return URL.createObjectURL(new Blob(chunks, { type }));
      } catch (e) {
        return url;                                    // let the <img> fetch it the plain way
      } finally {
        it.done = true;
      }
    },
    get raw() {
      if (timedOut() || !items.length) return (best = 1);
      const now = performance.now();
      let sum = 0, got = 0;
      for (const it of items) {
        sum += it.w;
        got += it.w * (it.done ? 1 : it.got != null ? it.got : .6 * (1 - Math.exp(-(now - it.t) / 1000 / CREEP_S)));
      }
      return (best = Math.max(best, got / sum));
    },
    get complete() { return timedOut() || items.every(it => it.done); },
  };
}

export function setBean(b, x, y, s, o) {
  b.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${b.rot}) scale(${s.toFixed(3)})`);
  b.el.style.opacity = o;
}
// A bean travelling from the chimney mouth, down the chimney, to its place. u: 0 at the mouth, 1 at rest.
function beanIn(b, u) {
  if (u <= 0) return setBean(b, MOUTH.x, MOUTH.y, .3, 0);
  const t = easeOut(clamp(u));
  const pt = bez(MOUTH, THROAT, { x: b.cx, y: b.cy }, t);
  setBean(b, pt.x, pt.y, lerp(.35, 1, t), clamp(u * 5));
}

// The beans of a logo (the <svg> made from LOGO_SVG). Each bean knows its place and r: 0 at the floor, 1 at the roof.
//   set(shown, nowMs)   shown: 0..1. Bean k (floor first) is let go when shown reaches (k + 1) / 105, and falls
//                       down the chimney to its place in 0.42 s. Call it every frame.
//   settled(nowMs)      every bean let go so far has landed
//   fullPose()          the full house, at once
//   count               how many beans have been let go
export function beanFill(svg) {
  const beans = [...svg.querySelectorAll('.bean')].map(el => ({ el, cx: +el.dataset.cx, cy: +el.dataset.cy, rot: +el.dataset.rot, i: +el.dataset.i, size: +el.dataset.size, at: -1 }));
  const order = [...beans].sort((a, b) => b.cy - a.cy), n = order.length;
  order.forEach((b, k) => { b.r = k / (n - 1); });
  return {
    beans,
    set(shown, now) {
      order.forEach((b, k) => {
        if (b.at < 0 && shown >= (k + 1) / n - 1e-9) b.at = now;
        beanIn(b, b.at < 0 ? 0 : (now - b.at) / DROP_MS);
      });
    },
    settled: now => order.every(b => b.at < 0 || now - b.at >= DROP_MS),
    fullPose() { for (const b of beans) { b.at = 0; setBean(b, b.cx, b.cy, 1, 1); } },
    get count() { return order.filter(b => b.at >= 0).length; },
  };
}
