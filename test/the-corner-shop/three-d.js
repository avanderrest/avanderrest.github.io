/* The 3D shop (?3d) works through the same real taps as the painted one.

   It loads the page with ?3d in a frame, waits for the models, and then on a fresh shop:
   orders a box of milk, taps its stack in the stockroom (the keeper walks in and lifts
   it), taps the first wall shelf (stacked), taps the counter (the keeper goes back to the
   till) and taps a bare patch of floor (walks there). Every tap is a pointer event at the
   point the 3D camera says that thing is, so it checks the hit test as well as the look. */
return (async () => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1200px;height:800px';
  f.src = '/the-corner-shop/index.html?3d&case=three-d';
  document.body.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  const w = f.contentWindow;
  let f3 = null;
  for (let i = 0; i < 100 && !f3; i++) { await new Promise((r) => setTimeout(r, 100)); f3 = w.__shop && w.__shop.floor3d(); }
  if (!f3) { f.remove(); return JSON.stringify({ pass: false, detail: 'the 3D shop never loaded' }); }

  const Hh = w.__shop, doc = w.document;
  const problems = [];
  Hh.freeze(true);
  Hh.resetGame();
  doc.getElementById('help').hidden = true;
  const st = () => Hh.state;
  const run = (s) => { for (let i = 0; i < s * 20; i++) Hh.tick(0.05); };
  const canvas = doc.getElementById('floor');
  const tapAt = (x, h, y) => {
    const p = f3.project(x, h, y), r = canvas.getBoundingClientRect();
    const o = { clientX: r.left + p.x * r.width, clientY: r.top + p.y * r.height, bubbles: true, pointerId: 1, pointerType: 'mouse' };
    canvas.dispatchEvent(new w.PointerEvent('pointerdown', o));
    canvas.dispatchEvent(new w.PointerEvent('pointerup', o));
    return f3.pick(p.x, p.y);
  };

  Hh.setTab('orders');
  doc.querySelector('[data-order="milk"][data-d="1"]').click();
  doc.getElementById('btn-order').click();
  const crate = Hh.shop.crates().find((c) => c.pid === 'milk');
  if (!crate) problems.push('no milk in the stockroom after ordering');
  const PALLET_AT = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 2], [3, 2]];
  const [pc, pr] = crate ? PALLET_AT[crate.pallet] : [0, 0];

  const hitPallet = tapAt(pc + 0.27 + (crate ? crate.side : 0) * 0.47, 0.3, pr + 0.56);
  run(8);
  if (!hitPallet || hitPallet.slot == null) problems.push('the milk stack tapped as ' + JSON.stringify(hitPallet));
  if (!st().carry || st().carry.pid !== 'milk') problems.push('the keeper is not carrying the milk');

  const F = Hh.FACINGS[0];
  const hitShelf = tapAt(F.x + 1, 0.8, F.y + 0.5);
  run(10);
  if (!hitShelf || hitShelf.facing !== 0) problems.push('the first shelf tapped as ' + JSON.stringify(hitShelf));
  if (st().slots[0] !== 'milk' || st().stock[0] !== 8) problems.push('shelf 0 holds ' + st().slots[0] + ' x' + st().stock[0]);
  if (st().carry) problems.push('still carrying ' + st().carry.pid);

  const hitTill = tapAt(15, 0.6, 9.5);
  run(8);
  if (!hitTill || !hitTill.till) problems.push('the counter tapped as ' + JSON.stringify(hitTill));
  if (!Hh.shop.atTill()) problems.push('the keeper did not get back to the till');

  const hitFloor = tapAt(10, 0, 7);
  run(8);
  const kx = Hh.keeper.x, ky = Hh.keeper.y;
  if (hitFloor) problems.push('bare floor tapped as ' + JSON.stringify(hitFloor));
  if (Math.hypot(kx - 10, ky - 7) > 0.3) problems.push('walked to ' + kx.toFixed(2) + ',' + ky.toFixed(2) + ', not 10,7');

  const models = Object.keys(f3.three.models).length;
  f.remove();
  return JSON.stringify({
    pass: !problems.length,
    detail: problems.length ? problems.join('; ')
      : models + ' models in; milk lifted from pallet ' + (crate.pallet * 2 + crate.side) + ', 8 stacked on shelf 0, back at the till, walked to 10,7 by a floor tap',
  });
})();
