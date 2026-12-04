// The front page in a real browser, from a phone to a 4K screen: it fits in two screen
// heights (her rule for the page), nothing scrolls sideways, every card is a named link or
// a named toy, the forecast, planner and toys have mounted, and a row's arrow moves it.
const cases = [
  { w: 390, h: 844 },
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
    f.remove();
    resolve({ ...c, bottom, sideways, cards: cards.length, unnamed, mounted, steps,
      pass: bottom <= 2 * c.h && !sideways && !unnamed && mounted && steps && cards.length > 0 });
  }, 2500);
  document.body.appendChild(f);
});

return (async () => {
  const out = [];
  for (const c of cases) out.push(await measure(c));
  return JSON.stringify({
    pass: out.every((o) => o.pass),
    detail: out.map((o) => `${o.w}x${o.h}: ${o.bottom}px tall of ${2 * o.h}, ${o.cards} cards` +
      `${o.unnamed ? `, ${o.unnamed} unnamed` : ''}${o.sideways ? ', scrolls sideways' : ''}` +
      `${o.mounted ? '' : ', forecast/planner/toys missing'}${o.steps ? '' : ', arrow did not move the row'}`).join('; '),
  });
})();
