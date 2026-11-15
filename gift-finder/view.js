/* Gift Finder: the screen. Draws the current question as a gift tag, turns taps into sim
   verbs, saves, and on the results page asks Open Library for the newest books by or about
   anyone named. That lookup is the page's only network request; shops are links to their
   own search pages, never scraped. */
import { createGiftFinder, parseWish, shopLinks, lab, SAVE_KEY, BUD, CAT, INT, IDEA, LIVES } from './sim.js';
import { store, setting } from '../lib/save.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------

const OL = 'https://openlibrary.org/search.json';
const OL_FIELDS = 'title,first_publish_year,author_name,cover_i,language';
const LOOKUP_MS = 9000;
const BOOKS_SHOWN = 3;

const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const save = store(SAVE_KEY);
const curPref = setting('gift-finder-cur', '£');
let cur = curPref.get();
$('#cur').value = cur;

const F = createGiftFinder({ saved: save.load(), on: () => save.save(F.serialize()) });
const money = (n) => cur + n;

// ---------- questions ----------

function optionsFor(q, a) {
  if (q.budget) return BUD.map(([lo, hi], i) => [i, hi >= 1000 ? `${money(lo)} or more` : lo ? `${money(lo)}–${money(hi)}` : `Under ${money(hi)}`]);
  return q.o;
}

function heardHTML(text) {
  const w = parseWish(text);
  if (!w.length) return '';
  return '<div class="heard"><span class="sub">We heard:</span>' + w.map((x) =>
    `<span class="chip">${x.kind === 'book' ? `📖 ${x.rel === 'about' ? 'a book about' : x.rel === 'by' ? 'a book by' : 'a book by or about'} ${esc(x.person)}`
      : x.kind === 'idea' ? `🎁 ${esc(IDEA[x.id].n.toLowerCase())}` : `🔎 “${esc(x.raw)}”`}</span>`).join('') + '</div>';
}

function renderQuestion() {
  const qs = F.questions(), i = F.S.step, q = qs[i], a = F.view();
  $('#pg').style.width = Math.min(100, (i / qs.length) * 100) + '%';
  let h = `<section class="tag" data-q="${q.id}"><p class="sub">Question ${i + 1}${q.root ? ` · ${esc(lab(INT, q.root))}` : ''}</p><h2>${esc(q.t)}</h2>${q.s ? `<p class="sub">${esc(q.s)}</p>` : ''}`;
  const back = i ? '<button class="ghost" data-a="back" type="button">Back</button>' : '<span></span>';

  if (q.text) {
    const v = F.S.ans[q.id] || '';
    h += `<textarea id="txt" rows="2" placeholder="${esc(q.ph || '')}" aria-label="${esc(q.t)}">${esc(v)}</textarea>`;
    if (q.id === 'wish' || q.id === 'loved') h += `<div id="heard">${heardHTML(v)}</div>`;
    h += `<div class="row">${back}<span class="right"><button class="ghost" data-a="skip" type="button">Skip</button><button class="btn" data-a="text" type="button">Continue</button></span></div>`;
  } else if (q.past) {
    h += '<div>' + Object.entries(CAT).map(([c, l]) => `<div class="pr"><span>${esc(l)}</span><span class="seg">` +
      `<button type="button" data-a="tog" data-k="pastGood" data-v="${c}" aria-pressed="${a.pastGood.includes(c)}">Went down well</button>` +
      `<button type="button" data-a="tog" data-k="pastBad" data-v="${c}" aria-pressed="${a.pastBad.includes(c)}">Missed</button></span></div>`).join('') + '</div>';
    h += `<div class="row">${back}<button class="btn" data-a="next" type="button">Show my ideas</button></div>`;
  } else if (q.multi) {
    const imp = a.implied.int || [];
    h += '<div class="opts">' + q.o.map(([v, l]) => `<button class="opt" type="button" data-a="tog" data-k="int" data-v="${v}" aria-pressed="${a.int.includes(v)}">${esc(l)}${imp.includes(v) && !F.S.ans.int.includes(v) ? '<br><small class="sub">from what they asked for</small>' : ''}</button>`).join('') + '</div>';
    h += `<div class="row">${back}<button class="btn" data-a="next" type="button" ${a.int.length ? '' : 'disabled'}>Continue</button></div>`;
  } else {
    const chosen = F.S.ans[q.id];
    h += '<div class="opts">' + optionsFor(q, a).map(([v, l]) => `<button class="opt${v === '' ? ' unsure' : ''}" type="button" data-a="pick" data-k="${q.id}" data-v="${v}" aria-pressed="${chosen != null && String(chosen) === String(v)}">${esc(l)}</button>`).join('') + '</div>';
    h += `<div class="row">${back}</div>`;
  }
  app.innerHTML = h + '</section>';
  const t = $('#txt');
  if (t) {
    t.focus({ preventScroll: true });
    t.addEventListener('input', () => { if ($('#heard')) $('#heard').innerHTML = heardHTML(t.value); });
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); act({ a: 'text' }); } });
  }
}

// ---------- results ----------

function shopsHTML(q, books = false) {
  return `<p class="search">Searching for <b>${esc(q)}</b></p><div class="shops">` +
    shopLinks(q, cur, books).map((s, i) => `<a class="${i ? '' : 'first'}" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('') + '</div>';
}

let lookups = 0;
function bookCard(title, person, rel, q, note = '') {
  const id = 'bk' + (lookups++);
  queueMicrotask(() => fillBooks(id, person, rel, q));
  return `<article class="card"><p class="kicker" style="margin:0">${esc(note)}</p><h3>${esc(title)}</h3>` +
    `<div id="${id}"><p class="loading">Looking up the newest books…</p></div>` +
    `<p class="sub" style="margin-top:12px;font-size:14px">Not there? Very new books can take a few weeks to reach the catalogue; the bookshops will have it.</p>${shopsHTML(q, true)}</article>`;
}

function renderResults() {
  $('#pg').style.width = '100%';
  const r = F.results();
  let h = `<section class="tag"><h2>${r.asked.length ? 'Here’s what we found' : r.ideas.length ? 'Your best ideas' : 'No ideas left'}</h2><p class="sub">${esc(F.summary().map((s, i) => (i === 3 ? cur + s.replace('–', '–' + cur) : s)).join(', '))}</p>`;
  if (!r.ideas.length && !r.asked.length) h += '<p>Nothing fits those answers. Try a wider budget, or fewer “not for them”.</p>';
  h += '</section>';

  if (r.asked.length) {
    h += '<p class="kicker">What they asked for</p>';
    for (const x of r.asked) {
      if (x.kind === 'book') h += bookCard(`${x.rel === 'about' ? 'A book about' : x.rel === 'by' ? 'A book by' : 'Books by or about'} ${x.person}`, x.person, x.rel, x.q, `“${x.raw}”`);
      else if (x.kind === 'idea') h += `<article class="card"><p class="kicker" style="margin:0">“${esc(x.raw)}”</p><h3>${esc(x.n)}</h3><p>${esc(x.d)} <span class="sub">About ${money(x.lo)}–${money(x.hi)}.</span></p>${shopsHTML(x.q)}</article>`;
      else h += `<article class="card"><p class="kicker" style="margin:0">In their words</p><h3>${esc(x.raw)}</h3>${shopsHTML(x.q)}</article>`;
    }
  }
  if (r.admire) {
    h += '<p class="kicker">Someone they admire</p>';
    h += bookCard(`Books by or about ${r.admire.person}`, r.admire.person, 'both', r.admire.q);
  }
  for (const m of r.more) {
    h += '<p class="kicker">More like what they loved</p>';
    h += asyncCard(`If they loved ${m.person}`, `“${m.raw}”`, m.q, async () => {
      const { subjects, books: docs } = await likeThis(m.person);
      if (!subjects.length) return `<p class="loading">The catalogue doesn’t say what ${esc(m.person)}’s books are about.</p>`;
      return `<p class="sub" style="font-size:14px">New books on the same shelves: ${subjects.map(esc).join(', ')}.</p>` +
        (docs.length ? bookList(docs) : '<p class="loading">Nothing new on those shelves yet.</p>');
    });
  }
  if (r.memoirs) {
    h += '<p class="kicker">New memoirs</p>';
    h += asyncCard(r.memoirs.label, '', r.memoirs.q, async () => {
      const docs = await shelf(r.memoirs.subjects, r.memoirs.not);
      return docs.length ? bookList(docs) : '<p class="loading">Nothing new in the catalogue on that shelf.</p>';
    });
  }
  if (r.ideas.length) {
    h += `<p class="kicker">${r.asked.length ? 'More ideas' : 'Ideas'}</p>`;
    r.ideas.forEach((g, k) => {
      h += `<article class="${k || r.asked.length ? 'card' : 'tag'}" data-idea="${g.id}"><div class="pct">${g.pct}% match</div><h3>${esc(g.n)}</h3>` +
        `<p>${esc(g.d)} <span class="sub">About ${money(g.lo)}–${money(g.hi)}.</span></p>` +
        `<div class="chips">${g.why.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}${g.bad.map((w) => `<span class="chip bad">${esc(w)}</span>`).join('')}</div>` +
        shopsHTML(g.q) +
        `<div class="why-not" id="wn-${g.id}"><button class="ghost" type="button" data-a="notfor" data-i="${g.id}">Not for them</button></div></article>`;
    });
  }
  h += '<div class="row"><button class="ghost" data-a="back" type="button">Change answers</button><button class="btn" data-a="restart" type="button">Start over</button></div>';
  app.innerHTML = h;
}

// Open Library: newest first, one edition per title, by = they wrote it, about = it's about them
const cache = new Map();
function memo(key, make) {
  if (cache.has(key)) return cache.get(key);
  const p = make();
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}
async function olGet(query, limit = 30, fields = OL_FIELDS) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), LOOKUP_MS);
  try {
    const res = await fetch(`${OL}?${query}&sort=new&limit=${limit}&fields=${fields}`, { signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).docs || [];
  } finally { clearTimeout(t); }
}
const surnameOf = (p) => p.toLowerCase().split(' ').pop();
const wroteBy = (d, people) => (d.author_name || []).some((n) => people.some((p) => n.toLowerCase().includes(surnameOf(p))));
function tidy(docs, n = BOOKS_SHOWN) {
  const seen = new Set(), out = [];
  for (const d of docs) {
    if (d.language && !d.language.includes('eng')) continue;
    // "Judi: Behind the Scenes" and "Behind the Scenes" are one book in two editions
    const k = d.title.toLowerCase().split('(')[0].replace(/[^a-z0-9]+/g, ' ').trim();
    if ([...seen].some((s) => s.endsWith(k) || k.endsWith(s))) continue;
    seen.add(k); out.push(d);
    if (out.length >= n) break;
  }
  return out;
}

// The newest life stories of some kind of person (Actors, Comedians), from the last couple
// of years, merged newest first. Requiring a biography subject keeps out the textbooks and
// joke books that share a shelf name.
function shelf(subjects, not = []) {
  return memo('shelf|' + subjects.join('|') + '|' + not.join('|'), async () => {
    const y = new Date().getFullYear();
    const lists = await Promise.all(subjects.map((s) => olGet('q=' + encodeURIComponent(
      `subject:"${s}" AND (subject:biography OR subject:autobiography) AND first_publish_year:[${y - 2} TO ${y}]`), 20).catch(() => [])));
    const docs = lists.flat().filter((d) => !wroteBy(d, not)).sort((a, b) => (b.first_publish_year || 0) - (a.first_publish_year || 0));
    return tidy(docs, BOOKS_SHOWN + 2);
  });
}

// "She loved Stephen Fry's autobiography": the subjects on that person's books, then the
// newest books that share them. Open Library's subjects are patchy, so this finds *a* shelf
// of similar books, not necessarily the one you had in mind.
// Only subjects that name a kind of person count: "Humor" on a comedian's books would
// otherwise bring in children's joke books.
const PEOPLE = new Set(Object.values(LIVES).flatMap((l) => l.subjects).map((s) => s.toLowerCase()));
function likeThis(person) {
  return memo('like|' + person.toLowerCase(), async () => {
    const theirs = (await olGet(`author=${encodeURIComponent(person)}`, 40, 'title,subject,author_name')).filter((d) => wroteBy(d, [person]));
    const count = {};
    for (const d of theirs) for (const s of d.subject || []) if (PEOPLE.has(s.toLowerCase())) count[s] = (count[s] || 0) + 1;
    const subjects = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s);
    return { subjects, books: subjects.length ? await shelf(subjects, [person]) : [] };
  });
}

function bookList(docs) {
  return '<ul class="books">' + docs.map((d) => {
    const by = (d.author_name || []).slice(0, 2).join(' and ');
    const link = shopLinks(`${d.title} ${by}`, cur, true)[0].url;
    const img = d.cover_i ? `<img src="https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg" alt="" loading="lazy">` : '<span class="nocover"></span>';
    return `<li>${img}<div><a href="${esc(link)}" target="_blank" rel="noopener"><span class="t">${esc(d.title)}</span></a><div class="m">${esc(by)}${d.first_publish_year ? ' · ' + d.first_publish_year : ''}</div></div></li>`;
  }).join('') + '</ul>';
}

function asyncCard(title, note, q, load) {
  const id = 'bk' + (lookups++);
  queueMicrotask(async () => {
    let html;
    try { html = await load(); } catch (e) { html = '<p class="loading">Couldn’t reach the book catalogue just now. The bookshop links below still work.</p>'; }
    const el = document.getElementById(id); if (el) el.innerHTML = html;
  });
  return `<article class="card">${note ? `<p class="kicker" style="margin:0">${esc(note)}</p>` : ''}<h3>${esc(title)}</h3>` +
    `<div id="${id}"><p class="loading">Looking up the newest books…</p></div>${shopsHTML(q, true)}</article>`;
}

function books(person, rel) {
  return memo(rel + '|' + person.toLowerCase(), async () => {
    const get = (param) => olGet(`${param}=${encodeURIComponent(person)}`);
    const wrote = (d) => wroteBy(d, [person]);
    const out = {};
    if (rel !== 'about') out.by = tidy((await get('author')).filter(wrote));
    if (rel !== 'by') out.about = tidy((await get('person')).filter((d) => !wrote(d)));
    return out;
  });
}

async function fillBooks(id, person, rel, q) {
  let html;
  try {
    const r = await books(person, rel);
    const list = bookList;
    const parts = [];
    if (r.by) parts.push(r.by.length ? (rel === 'both' ? `<p class="groupname">By ${esc(person)}</p>` : '') + list(r.by) : `<p class="loading">No books by ${esc(person)} in the catalogue.</p>`);
    if (r.about && r.about.length) parts.push(`<p class="groupname">About ${esc(person)}</p>` + list(r.about));
    else if (r.about && rel === 'about') parts.push(`<p class="loading">No books about ${esc(person)} in the catalogue.</p>`);
    html = parts.join('');
  } catch (e) {
    html = '<p class="loading">Couldn’t reach the book catalogue just now. The bookshop links below still work.</p>';
  }
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

// ---------- input ----------

function render(keepScroll = false) {
  const y = scrollY;
  if (F.done()) renderResults(); else renderQuestion();
  scrollTo(0, keepScroll ? y : 0);
}

function act(d) {
  let keep = false;
  if (d.a === 'pick') F.pick(d.k, d.v);
  else if (d.a === 'tog') { F.toggle(d.k, d.v); keep = true; }
  else if (d.a === 'text') { const q = F.current(); F.answer(q.id, ($('#txt').value || '').trim()); F.next(); }
  else if (d.a === 'skip') { const q = F.current(); F.answer(q.id, ''); F.next(); }
  else if (d.a === 'next') F.next();
  else if (d.a === 'back') F.back();
  else if (d.a === 'restart') F.restart();
  else if (d.a === 'notfor') {
    $('#wn-' + d.i).innerHTML = '<span>Why not?</span>' + [['price', 'Too pricey'], ['have', 'Already has one'], ['style', 'Not their kind of thing']]
      .map(([w, l]) => `<button class="tiny" type="button" data-a="ex" data-i="${d.i}" data-w="${w}">${l}</button>`).join('');
    return;
  } else if (d.a === 'ex') { F.exclude(d.i, d.w); keep = true; }
  render(keep);
}
app.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act(b.dataset); });
$('#cur').addEventListener('change', (e) => { cur = curPref.set(e.target.value); render(true); });
$('#help').addEventListener('click', (e) => { const h = $('#howto'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', String(!h.hidden)); });

render();

expose('__gift', {
  F, render, books, likeThis, shelf,
  get state() { return F.S; },
  text: () => JSON.stringify({ step: F.S.step, q: (F.current() || {}).id || 'results', ans: F.S.ans, ex: F.S.ex }),
});
