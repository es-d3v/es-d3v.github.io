// Caffeine Villas — "What guests say". Everything shown comes from data/reviews.json, so the rating, the count and the
// guests' reviews can be changed in that one file with no change to the page. A review is shown only if its text has
// been pasted in; the list of things guests mention is a summary in the site's own words and is labelled as one.
const box = document.getElementById('reviews');
if (box) fetch('data/reviews.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
  box.querySelector('.reviews-num b').textContent = d.rating;
  box.querySelector('.reviews-count').textContent = `from ${d.count} reviews on Google, ${d.asOf}`;
  box.querySelector('.reviews-link').href = d.url;
  const themes = box.querySelector('.reviews-themes ul');
  for (const t of d.themes || []) themes.appendChild(Object.assign(document.createElement('li'), { textContent: t }));
  if (!(d.themes || []).length) box.querySelector('.reviews-themes').hidden = true;
  const quotes = box.querySelector('.reviews-quotes');
  for (const q of (d.quotes || []).filter(q => q.text && q.text.trim())) {
    const fig = document.createElement('figure');
    fig.className = 'quote';
    fig.appendChild(Object.assign(document.createElement('blockquote'), { textContent: q.text.trim() }));
    fig.appendChild(Object.assign(document.createElement('figcaption'), { textContent: [q.name, q.when, 'on Google'].filter(Boolean).join(' · ') }));
    quotes.appendChild(fig);
  }
  quotes.hidden = !quotes.children.length;
  box.hidden = false;
}).catch(() => { /* no file: the section stays hidden */ });
