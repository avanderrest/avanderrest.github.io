// The front page in a real browser, from a phone to a 4K screen: it fits in two screen
// heights (her rule for the page; phones too: since 2026-12-05 they show less and link on,
// in grids), nothing scrolls sideways, every card is a named link or a named toy, the forecast,
// planner and toys have mounted, and a row's arrow moves it. On a phone: games two across
// with no arrows, Games only the live toys and tools then "More games", the first photos
// (not the pigeons or the lizard, her call) then
// "More photos" (links to games.html and photos.html), and a tapped photo opens full size.
const cases = [
  { w: 390, h: 844 },
  { w: 360, h: 740 },
  { w: 1000, h: 800 },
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
    // the games row's arrow moves it on
    const track = d.querySelector('.sb-shelf-games .sb-track');
    const next = d.querySelector('.sb-shelf-games .sb-next');
    let steps = true;
    if (track.scrollWidth > track.clientWidth + 2) {
      const before = track.scrollLeft;
      next.click();
      await new Promise((r) => setTimeout(r, 700));
      steps = track.scrollLeft > before;
    }
    // phones: the grid, the first photos and the lightbox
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
      const photo = d.querySelector('.sb-photo');
      photo.click();
      await new Promise((r) => setTimeout(r, 200));
      const box = d.querySelector('.sb-lightbox');
      const opened = !!box && box.open && box.querySelector('img').src.length > 0 && box.querySelector('.sb-lb-cap a').href === photo.href;
      box?.querySelector('.sb-lb-next').click();
      const moved = !!box && box.querySelector('.sb-lb-cap a').href !== photo.href;
      box?.close();
      const sad = !!d.querySelector('.sb-side-sad .sb-play')?.offsetParent;   // Sad Flower lives on photos.html on phones
      const offPhone = [...d.querySelectorAll('.sb-photo')].filter((p) => p.offsetParent && /Summer Sun|Lizards/.test(p.title)).length;
      const ok = twoAcross && !arrows && games === 0 && toys.length === 4 && shown === 4 && !offPhone && more && opened && moved && !sad;
      phone = `${twoAcross ? 'two across' : 'NOT two across'}${arrows ? ', arrows showing' : ''}, ${games} postcards, ${toys.join(' / ')}, ${shown} photos` +
        `, More links ${links.join(' ') || 'missing'}${opened ? ', lightbox' : ', lightbox did not open'}${moved ? '' : ', next did not move'}${sad ? ', Sad Flower showing' : ''}`;
      if (!ok) phone = 'FAIL ' + phone;
    }
    f.remove();
    const limit = (c.screens || 2) * c.h;
    resolve({ ...c, bottom, limit, sideways, cards: cards.length, unnamed, mounted, steps, phone,
      pass: bottom <= limit && !sideways && !unnamed && mounted && steps && cards.length > 0 && !phone.startsWith('FAIL') });
  }, 2500);
  document.body.appendChild(f);
});

return (async () => {
  const out = [];
  for (const c of cases) out.push(await measure(c));
  return JSON.stringify({
    pass: out.every((o) => o.pass),
    detail: out.map((o) => `${o.w}x${o.h}: ${o.bottom}px tall of ${o.limit}, ${o.cards} cards${o.phone ? ` (${o.phone})` : ''}` +
      `${o.unnamed ? `, ${o.unnamed} unnamed` : ''}${o.sideways ? ', scrolls sideways' : ''}` +
      `${o.mounted ? '' : ', forecast/planner/toys missing'}${o.steps ? '' : ', arrow did not move the row'}`).join('; '),
  });
})();
