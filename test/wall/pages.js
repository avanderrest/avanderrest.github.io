// games.html and photos.html, where a phone's "More games" / "More photos" go: at a phone's
// width and a desktop's, every game (or photograph) is there in a grid, nothing scrolls
// sideways, the arrow goes back to the front page, and on photos.html every photo links to
// its journal post.
const cases = [
  { page: 'games.html', w: 390, h: 844 },
  { page: 'games.html', w: 1400, h: 900 },
  { page: 'photos.html', w: 390, h: 844 },
  { page: 'photos.html', w: 1400, h: 900 },
];

const measure = (c) => new Promise((resolve) => {
  const f = document.createElement('iframe');
  f.style.cssText = `position:absolute;left:-99999px;top:0;width:${c.w}px;height:${c.h}px;border:0`;
  f.src = '/' + c.page + '?pagescheck=' + c.w;
  f.onload = () => setTimeout(async () => {
    const d = f.contentDocument;
    const cards = [...d.querySelectorAll(c.page === 'games.html' ? '.gm-postcard' : '.sb-photo')];
    const sideways = d.documentElement.scrollWidth > d.documentElement.clientWidth + 1;
    const home = d.querySelector('.sb-sub-home')?.getAttribute('href') === 'index.html';
    // how many cards stand in the grid's first line (toys and tools included on games.html)
    const firsts = [...d.querySelectorAll('.sb-grid')][0].children;
    const across = [...firsts].filter((a) => Math.abs(a.getBoundingClientRect().top - firsts[0].getBoundingClientRect().top) < 20).length;
    const unnamed = cards.filter((a) => !(a.getAttribute('aria-label') || a.querySelector('img[alt]:not([alt=""])'))).length;
    let box = 'n/a', sad = true;
    if (c.page === 'photos.html') {
      // every photograph is a plain link to its journal post (the gallery is there)
      box = cards.every((a) => a.tagName === 'A' && a.href.startsWith('https://ambervanderrest.wordpress.com/')) ? 'links to the journal' : 'did not open';
      sad = !!d.querySelector('.sb-sub-sad .sb-play')?.offsetParent;   // Sad Flower's clip ends the page
    }
    f.remove();
    // games.html starts with the front page's toys and tools, the live ones mounted and playable
    const extra = c.page === 'games.html' ? [...d.querySelectorAll('.sb-grid > .sb-play')] : [];
    if (c.page === 'games.html') {
      const links = extra.map((a) => a.getAttribute('href')).filter(Boolean);
      const live = [...d.querySelectorAll('.sb-grid [data-toy]')];
      if (!links.includes('image-studio/index.html') || !live.length || !live.every((b) => b.querySelector('canvas'))) sad = false;
    }
    resolve({ ...c, extra, cards: cards.length, across, sideways, home, unnamed, box,
      sad, pass: cards.length > 0 && across >= 2 && !sideways && home && !unnamed && box !== 'did not open' && sad });
  }, 1500);
  document.body.appendChild(f);
});

return (async () => {
  const out = [];
  for (const c of cases) out.push(await measure(c));
  return JSON.stringify({
    pass: out.every((o) => o.pass),
    detail: out.map((o) => `${o.page} at ${o.w}: ${o.cards} cards${o.extra.length ? ` + ${o.extra.length} toys/tools` : ''}, ${o.across} across` +
      `${o.sideways ? ', scrolls sideways' : ''}${o.home ? '' : ', no way home'}${o.unnamed ? `, ${o.unnamed} unnamed` : ''}` +
      `${o.box !== 'n/a' ? ', ' + o.box + (o.sad ? ', Sad Flower at the end' : ', NO Sad Flower') : ''}`).join('; '),
  });
})();
