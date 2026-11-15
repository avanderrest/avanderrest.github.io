// The real page, answered through its buttons for your mum's wish; the results show both
// asked-for cards with shop links. The live book lookup is reported, not required (the
// test machine may be offline).
const G = window.__gift;
G.F.restart(); G.render();
const click = (sel) => { const b = document.querySelector(sel); if (!b) throw new Error('no ' + sel); b.click(); };
const seen = [];
for (let n = 0; n < 30 && !G.F.done(); n++) {
  const q = G.F.current(); seen.push(q.id);
  const pre = { who: 'parent', age: 's', occ: 'b', budget: '1', mat: 'thick', style: 'useful' };
  if (q.id === 'wish') { document.querySelector('#txt').value = 'Judi Dench’s new autobiography and a yoga mat'; click('[data-a="text"]'); }
  else if (q.text) click('[data-a="skip"]');
  else if (q.multi) { click('[data-a="next"]'); }
  else if (q.past) click('[data-a="next"]');
  else click(`[data-a="pick"][data-k="${q.id}"][data-v="${pre[q.id] ?? ''}"]`);
}
const cards = [...document.querySelectorAll('article.card h3')].map((h) => h.textContent);
const shops = document.querySelectorAll('.shops a').length;
const matSearch = [...document.querySelectorAll('.search b')].map((b) => b.textContent).find((t) => /yoga mat/.test(t));
let live = 'no lookup';
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 250));
  const l = document.querySelector('[id^="bk"]');
  if (l && !/Looking up/.test(l.textContent)) { live = l.querySelectorAll('li').length + ' books listed: ' + [...l.querySelectorAll('.t')].map((t) => t.textContent).join(' / '); break; }
}
const pass = G.F.done() && cards.some((c) => /Judi Dench/.test(c)) && matSearch === 'extra thick 8mm yoga mat' && shops >= 6;
return JSON.stringify({ pass, detail: `asked ${seen.join('>')}; cards: ${cards.join(' | ')}; mat search "${matSearch}"; ${shops} shop links; lookup: ${live}` });
