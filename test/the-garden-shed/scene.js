/* All three places have to stay playable when they are full.

   Since 2026-12-04 the garden, the shed and the stall are one three.js scene, and the
   page pins its own pieces over it: the arrows at the edges, the goals pill, the note
   along the bottom, the card by the vase, the price board and the customer's speech
   bubble. Nothing about any of that fails loudly. A card left over the flower shelf, a
   bubble over the arrangements on the counter, an arrow over the can, a pot whose pick
   box is shadowed by its neighbour's: all still leave a working-looking page that eats
   the player's clicks.

   So, with every pot in use, a full set of shelves, four arrangements out and a
   customer waiting: in each place, every thing you can click (each pot, packet, vase,
   reel, bucket, flower in the bench vase, arrangement, the customer, the sign) has its
   middle on screen, no part of the page covers that point, and a press there picks that
   very thing. On a screen too narrow to show a whole place, a thing may wait off to the
   side for the player to pan to it. Then every picture the page shows actually loaded. */
return (async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const G = window.__gardenShed;
  if (!G) return JSON.stringify({ pass: false, detail: 'window.__gardenShed is not exposed' });

  const S = G.fresh('Test');
  const pot = (crop, progress, extra) => ({ crop, progress, dry: 0, wilted: false, picks: 0, ...extra });
  const days = (k) => G.FLOWERS[k.split('-')[0]].days;
  S.pots = [
    pot('rose-red', days('rose-red')), pot('tulip-yellow', 0), pot('daisy-white', days('daisy-white')),
    pot('sweetpea-pink', 2, { dry: 2 }), pot('forgetmenot-blue', 3), pot('tulip-red', 2, { wilted: true, dry: 3 }),
    { crop: null, progress: 0, dry: 0, wilted: false, picks: 0 }, pot('sunflower-yellow', days('sunflower-yellow')),
  ];
  S.bucket = ['rose-red', 'rose-white', 'tulip-yellow', 'tulip-red', 'daisy-white', 'sweetpea-pink', 'forgetmenot-blue', 'sunflower-yellow', 'lavender-purple', 'iris-blue']
    .map((k, i) => ({ k, n: 2 + (i % 3), age: i % 4 }));
  S.packets = [{ k: 'sweetpea-white', n: 2 }, { k: 'sunflower-yellow', n: 1 }, { k: 'rose-pink', n: 1 }, { k: 'dahlia-orange', n: 1 }, { k: 'hyacinth-blue', n: 3 }, { k: 'iris-white', n: 1 }];
  S.shop = { today: 0, paused: false, last: null, cust: { id: 't-o', who: 'A lady in a good hat', face: '👩‍🦳', want: 'sorry', extras: [{ t: 'noColour', v: 'red' }], story: 'x', accepted: false, qs: ['who', 'say'], asked: [] } };
  S.bench = { vase: 'urn', stems: ['rose-red', 'tulip-yellow', 'daisy-white', 'sweetpea-pink', 'forgetmenot-blue', 'lavender-purple', 'iris-blue'], ribbon: 'pink' };
  S.made = [
    { id: 'm1', vid: 'jar', stems: ['tulip-red', 'tulip-yellow', 'daisy-white'], ribbon: null, age: 0 },
    { id: 'm2', vid: 'bottle', stems: ['rose-red', 'rose-white'], ribbon: 'red', age: 3 },
    { id: 'm3', vid: 'urn', stems: ['sweetpea-pink', 'rose-red', 'tulip-red', 'daisy-white', 'forgetmenot-blue', 'tulip-yellow', 'rose-white'], ribbon: 'blue', age: 1 },
    { id: 'm4', vid: 'jug', stems: ['sunflower-yellow', 'tulip-yellow'], ribbon: 'yellow', age: 0 },
  ];
  S.kit = { rainbutt: true, coldframe: true, cellar: true, sign: true, deeppots: true };
  G.render();

  const problems = [];
  const canvas = document.getElementById('scene');
  const stage = document.getElementById('stage').getBoundingClientRect();
  const counts = [];
  const want = { 0: ['pot', 'packet', 'can'], 1: ['vase', 'reel', 'bucket', 'book', 'stem', 'benchvase', 'door'], 2: ['made', 'customer', 'sign'] };
  for (const [i, label] of [[0, 'garden'], [1, 'shed'], [2, 'stall']]) {
    G.goTo(i);
    G.settle();
    await sleep(i === 2 ? 1900 : 300); // the customer walks up the lane
    G.settle();
    const things = G.clickables();
    const narrow = G.pan.panMax > 0;
    let checked = 0, aside = 0;
    for (const kind of want[i]) if (!things.some((t) => t.kind === kind)) problems.push(`${label}: no ${kind} to click`);
    for (const t of things) {
      const on = t.x >= stage.left + 2 && t.x <= stage.right - 2 && t.y >= stage.top + 2 && t.y <= stage.bottom - 2;
      if (!on) { if (narrow) { aside += 1; continue; } problems.push(`${label}: ${t.name} is off the screen`); continue; }
      const top = document.elementFromPoint(t.x, t.y);
      if (top !== canvas) { problems.push(`${label}: ${t.name} is under ${top ? (top.id || top.className || top.tagName) : 'nothing'}`); continue; }
      const h = G.pickAt(t.x, t.y);
      const name = h ? `${h.t}${h.i ?? h.k ?? h.vid ?? h.c ?? h.id ?? ''}` : 'nothing';
      if (name !== t.name) problems.push(`${label}: a press on ${t.name} picks ${name}`);
      checked += 1;
    }
    counts.push(`${label} ${checked}${aside ? ` (+${aside} to pan to)` : ''}`);
  }
  // the customer's bubble and the board are only at the stall, the card only in the shed
  const shown = (id) => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden') && !!el.offsetParent; };
  if (!shown('dialog')) problems.push('no words on screen from the customer waiting at the stall');
  if (!shown('price-board')) problems.push('no price board at the stall');
  if (shown('bench-card')) problems.push('the bench card shows at the stall');
  G.goTo(1);
  G.settle();
  if (!shown('bench-card')) problems.push('no card by the vase on the bench');
  if (shown('dialog')) problems.push('the customer\'s bubble shows in the shed');

  // every picture: the <img>s on the page, the flowers on the packets, and the CSS backgrounds
  const urls = new Set([...document.querySelectorAll('img')].map((i) => i.getAttribute('src')).filter((u) => u && !u.startsWith('data:')));
  for (const p of S.packets) urls.add(`assets/flowers/${p.k}.png`);
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch (_) { continue; }
    for (const r of rules) for (const m of (r.cssText || '').matchAll(/url\("?(assets\/[^")]+\.(?:png|jpe?g|webp))"?\)/g)) urls.add(m[1]);
  }
  const broken = [];
  await Promise.all([...urls].map((u) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { if (!im.naturalWidth) broken.push(u); res(); };
    im.onerror = () => { broken.push(u); res(); };
    im.src = u;
  })));
  if (broken.length) problems.push(`did not load: ${broken.join(', ')}`);
  const perf = G.perf;

  return JSON.stringify({
    pass: problems.length === 0,
    detail: (problems.length ? problems.slice(0, 8).join('; ') + ' | ' : '')
      + `${innerWidth}x${innerHeight}: clear to click in ${counts.join(', ')}; ${urls.size} pictures loaded; ${perf.calls} draw calls, ${perf.tris} triangles`,
  });
})();
