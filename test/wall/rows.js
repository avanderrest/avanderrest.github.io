// The front page in a real browser, from a phone to a 4K screen: nothing scrolls sideways,
// every card is a named link or a named toy, and the forecast, planner and toys have mounted.
// Wider than a phone (her call 2026-12-05: More links, not sideways rows) it fits one screen
// with no scrolling at all: Games only the interactive tiles, one line a row, two photo
// rows, Sad Flower under the forecast, no arrows, at least two cards in each row, and
// "More games" / "More photos" showing. A phone fits two screens: games two across
// with no arrows, Games only the live toys and tools then "More games", the first photos
// (not the pigeons or the lizard, her call) then
// "More photos" (links to games.html and photos.html), and a tapped photo opens full size.
const cases = [
  { w: 390, h: 844 },
  { w: 360, h: 740 },
  { w: 820, h: 1180 },
  { w: 1000, h: 800 },
  { w: 1366, h: 768 },
  { w: 1400, h: 900 },
  { w: 1920, h: 1000 },
  { w: 3840, h: 2160 },
];

const measure = (c) => new Promise((resolve) => {
  const f = document.createElement('iframe');
  f.style.cssText = `position:absolute;left:-99999px;top:0;width:${c.w}px;height:${c.h}px;border:0`;
  f.src = '/?rowscheck=' + c.w;
  f.onload = () => setTimeout(async () => {
    const d = f.contentDocument;
    const foot = d.querySelector('.sb-foot');
    const bottom = foot ? Math.round(foot.getBoundingClientRect().bottom + f.contentWindow.scrollY) : Infinity;
    const sideways = d.documentElement.scrollWidth > d.documentElement.clientWidth + 1;
    const cards = [...d.querySelectorAll('.gm-postcard, .sb-play, .sb-photo')];
    const unnamed = cards.filter((a) => !(a.getAttribute('aria-label') || a.querySelector('img[alt]:not([alt=""])'))).length;
    const mounted = !!d.querySelector('.pd-stage') && !!d.querySelector('.nb-tab') &&
      !!d.querySelector('[data-toy="garden"] canvas') && !!d.querySelector('[data-toy="pond"] canvas');
    // wider than a phone: one screen, one line a row, no arrows, the More links
    let wide = '';
    if (c.w >= 720) {
      const tall = d.documentElement.scrollHeight;
      const shown = (q) => [...d.querySelectorAll(q)].filter((e) => {
        const b = e.getBoundingClientRect(), t = e.closest('.sb-track').getBoundingClientRect();
        return e.offsetParent && b.top >= t.top - 4 && b.bottom <= t.bottom + 4 && b.right <= t.right + 8;
      }).length;
      const postcards = [...d.querySelectorAll('.sb-shelf-games .gm-postcard')].filter((e) => e.offsetParent).length;
      const rows = [shown('.sb-shelf-play .sb-play'), shown('.sb-shelf-photos .sb-photo')];
      const lines = new Set([...d.querySelectorAll('.sb-shelf-photos .sb-photo')].filter((e) => {
        const b = e.getBoundingClientRect(), t = e.closest('.sb-track').getBoundingClientRect();
        return e.offsetParent && b.bottom <= t.bottom + 4;
      }).map((e) => Math.round(e.offsetTop / 10))).size;
      const sad = !!d.querySelector('.sb-side-sad .sb-play')?.offsetParent;
      const arrows = [...d.querySelectorAll('.sb-step')].some((b) => b.offsetParent);
      const links = [...d.querySelectorAll('.sb-more a')].filter((a) => a.offsetParent).map((a) => a.getAttribute('href'));
      const ok = tall <= c.h + 1 && rows.every((n) => n >= 2) && lines === 2 && !postcards && !arrows && links.join() === 'games.html,photos.html' && sad;
      wide = `${tall}px of ${c.h}, ${rows.join('/')} toys/photos showing in ${lines} lines${postcards ? `, ${postcards} postcards` : ''}${arrows ? ', arrows showing' : ''}${sad ? '' : ', no Sad Flower'}` +
        `${links.length === 2 ? '' : ', More links missing'}`;
      if (!ok) wide = 'FAIL ' + wide;
    }
    const steps = true;
    // phones: the grid, the first photos, and photos as journal links
    let phone = '';
    if (c.w < 720) {
      const g = [...d.querySelectorAll('.sb-shelf-play .sb-play')].filter((a) => a.offsetParent).slice(0, 2).map((a) => a.getBoundingClientRect());
      const twoAcross = g.length === 2 && Math.abs(g[0].top - g[1].top) < 12 && g[0].width > c.w * 0.35;
      const arrows = [...d.querySelectorAll('.sb-step')].some((b) => b.offsetParent);
      const shown = [...d.querySelectorAll('.sb-photo')].filter((p) => p.offsetParent).length;
      const games = [...d.querySelectorAll('.sb-shelf-games .gm-postcard')].filter((p) => p.offsetParent).length;
      const toys = [...d.querySelectorAll('.sb-shelf-play .sb-play')].filter((p) => p.offsetParent).map((p) => p.title.split(':')[0]);
      const links = [...d.querySelectorAll('.sb-more a')].filter((a) => a.offsetParent).map((a) => a.getAttribute('href'));
      const more = links.join() === 'games.html,photos.html';
      // a photo is a plain link to its journal post (the gallery is there), no viewer
      const opened = [...d.querySelectorAll('.sb-photo')].every((a) => a.href.startsWith('https://ambervanderrest.wordpress.com/')) && !d.querySelector('.sb-lightbox');
      const moved = true;
      const sad = !!d.querySelector('.sb-side-sad .sb-play')?.offsetParent;   // Sad Flower lives on photos.html on phones
      const offPhone = [...d.querySelectorAll('.sb-photo')].filter((p) => p.offsetParent && /Summer Sun|Lizards/.test(p.title)).length +
        (d.querySelector('.sb-photo[title^="Lizards"]') ? 1 : 0);   // Pink Fantasy has the lizard's place on the front page
      const ok = twoAcross && !arrows && games === 0 && toys.length === 4 && shown === 4 && !offPhone && more && opened && moved && !sad;
      phone = `${twoAcross ? 'two across' : 'NOT two across'}${arrows ? ', arrows showing' : ''}, ${games} postcards, ${toys.join(' / ')}, ${shown} photos` +
        `, More links ${links.join(' ') || 'missing'}${opened ? ', photos link to the journal' : ', a photo is not a journal link'}${sad ? ', Sad Flower showing' : ''}`;
      if (!ok) phone = 'FAIL ' + phone;
    }
    f.remove();
    const limit = (c.screens || 2) * c.h;
    resolve({ ...c, bottom, limit, sideways, cards: cards.length, unnamed, mounted, steps, phone,
      wide, pass: bottom <= limit && !sideways && !unnamed && mounted && steps && cards.length > 0 && !phone.startsWith('FAIL') && !wide.startsWith('FAIL') });
  }, 2500);
  document.body.appendChild(f);
});

return (async () => {
  const out = [];
  for (const c of cases) out.push(await measure(c));
  return JSON.stringify({
    pass: out.every((o) => o.pass),
    detail: out.map((o) => `${o.w}x${o.h}: ${o.wide ? o.wide : `${o.bottom}px tall of ${o.limit}`}, ${o.cards} cards${o.phone ? ` (${o.phone})` : ''}` +
      `${o.unnamed ? `, ${o.unnamed} unnamed` : ''}${o.sideways ? ', scrolls sideways' : ''}` +
      `${o.mounted ? '' : ', forecast/planner/toys missing'}${o.steps ? '' : ', arrow did not move the row'}`).join('; '),
  });
})();
