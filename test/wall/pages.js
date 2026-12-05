// games.html and photos.html, where a phone's "More games" / "More photos" go: at a phone's
// width and a desktop's, every game (or photograph) is there in a grid, nothing scrolls
// sideways, the arrow goes back to the front page, and on photos.html a tapped photo opens
// full size at any width.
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
    const across = cards.filter((a) => Math.abs(a.getBoundingClientRect().top - cards[0].getBoundingClientRect().top) < 20).length;
    const unnamed = cards.filter((a) => !(a.getAttribute('aria-label') || a.querySelector('img[alt]:not([alt=""])'))).length;
    let box = 'n/a', sad = true;
    if (c.page === 'photos.html') {
      cards[2].click();
      await new Promise((r) => setTimeout(r, 200));
      const lb = d.querySelector('.sb-lightbox');
      box = !!lb && lb.open && lb.querySelector('.sb-lb-cap a').href === cards[2].href ? 'opened' : 'did not open';
      lb?.close();
      sad = !!d.querySelector('.sb-sub-sad .sb-play')?.offsetParent;   // Sad Flower's clip ends the page
    }
    f.remove();
    // games.html also links the toys and tools a phone's front page leaves off
    const extra = c.page === 'games.html' ? [...d.querySelectorAll('.sb-grid > a.sb-play')].map((a) => a.getAttribute('href')) : [];
    if (c.page === 'games.html' && !extra.includes('image-studio/index.html')) sad = false;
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
      `${o.box !== 'n/a' ? ', lightbox ' + o.box + (o.sad ? ', Sad Flower at the end' : ', NO Sad Flower') : ''}`).join('; '),
  });
})();
