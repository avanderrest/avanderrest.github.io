/* You can stand on the coast, look at it, and walk it.

   Since 2026-12-03 Wayside is seen from your own eyes (scene.js, three.js). This walks the real
   page through the same code the keys drive (__wayside.walk / face / pickCard) and checks:
   - the land draws: the WebGL canvas holds more than mist;
   - laying: pick a card, pick it again, and it lands on the square you face;
   - walking onto it is the sim's step, and new ground brings laying back;
   - old ground does not: walk home and back and the hand stays down;
   - a click on a card lays it on the square you face (here through the drawn pointer that
     comes up over the hand when you look down past your feet);
   - you stop short of open ground, and of the woods off the edge of the road,
     instead of walking into them. */
return (async () => {
  const W = window.__wayside;
  const sim = W.sim;
  const problems = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try { localStorage.setItem('wayside-seen-help', '1'); } catch (e) { /* fine */ }
  W.setMode('solo');
  await wait(50);
  while (sim.dlg) sim.chooseOption(sim.dlg.options.length - 1);
  const S = W.S;
  for (let r = 0; r < 5; r++) for (let c = 1; c < 5; c++) S.grid[r][c] = null;   // a clear field to test in
  S.hand = ['meadow', 'meadow', 'meadow'];
  W.snapHero();
  W.render();
  await wait(100);

  // pixels: draw a frame and read it straight back
  const world = W.world;
  world.refresh();
  world.draw({ x: 0.5, y: 0.5, z: 2.5, yaw: 0, pitch: -0.2 });
  const gl = world.renderer.getContext();
  const wd = gl.drawingBufferWidth, ht = gl.drawingBufferHeight;
  const px = new Uint8Array(wd * ht * 4);
  gl.readPixels(0, 0, wd, ht, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let lit = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 8) + Math.abs(px[i + 1] - 10) + Math.abs(px[i + 2] - 22) > 30) lit++;
  const litShare = lit / (wd * ht);
  if (litShare < 0.2) problems.push(`only ${(litShare * 100).toFixed(0)}% of the view is anything but mist`);

  // lay east, onto the square you face
  W.face('right');
  const f = W.faced();
  if (f.r !== 2 || f.c !== 1) problems.push(`facing east from home faces ${f.r},${f.c}`);
  W.pickCard(0);
  if (S.selected !== 0) problems.push('picking a card did not hold it up');
  W.pickCard(0);
  const laid = W.cellAt(2, 1);
  if (!laid || laid.id !== 'meadow') problems.push('picking the card again did not lay it in front of you');
  if (sim.canPlace()) problems.push('could lay again before walking anywhere');

  // walk onto it
  let at = W.walk(1, 0, 0.7);
  if (at.hero.c !== 1) problems.push(`walking east ended on ${at.hero.r},${at.hero.c}, eye at ${at.x.toFixed(2)}`);
  if (!sim.canPlace()) problems.push('new ground did not bring laying back');

  // stopped short of open ground: nothing laid east of here yet
  at = W.walk(1, 0, 1.0);
  if (at.hero.c !== 1 || at.x > 2 - 0.2) problems.push(`walked into open ground: eye at ${at.x.toFixed(2)}, square ${at.hero.c}`);

  // lay east again with the drawn pointer: over a card it shows the ghost, a click lays it;
  // up off the tray it goes away. Then walk home and back: old ground earns nothing.
  sim.deselect();
  S.hand[2] = 'woods';
  const third = document.querySelectorAll('#hand .hcard')[2].getBoundingClientRect();
  if (!W.pointAt(third.left + third.width / 2, third.top + third.height / 2)) problems.push('the pointer did not come up over the hand');
  W.pointerClick();
  if (!W.cellAt(2, 2) || W.cellAt(2, 2).id !== 'woods') problems.push(`clicking the third card did not lay it ahead: ${W.cellAt(2, 2) && W.cellAt(2, 2).id}`);
  W.pointAt(third.left + 10, 40);
  if (W.pointing) problems.push('the pointer stayed up with nothing under it but sky');
  W.face('left');
  at = W.walk(1, 0, 1.0);
  if (at.hero.c !== 0) problems.push(`walking home ended on column ${at.hero.c}`);
  W.face('right');
  at = W.walk(1, 0, 0.5);
  if (at.hero.c !== 1) problems.push(`walking back ended on column ${at.hero.c}`);
  if (sim.canPlace()) problems.push('walking old ground brought laying back');

  // the woods off the edge of the road: row 0 is the last, so north of it you stop
  W.face('up');
  at = W.walk(1, 0, 2.0);
  if (at.z < 0.2) problems.push(`walked off the north edge of the road, to z ${at.z.toFixed(2)}`);

  // the lookout hill is a rise you walk up: its top is above the ground, its corners are not
  S.grid[4][3] = { id: 'lookout', up: true, used: false, mine: true, ch: 0 };
  const top = W.world.groundAt(3.5, 4.5), corner = W.world.groundAt(3.02, 4.02);
  if (!(top > 0.3) || corner !== 0) problems.push(`the hill stands ${top} high in the middle and ${corner} at the corner`);

  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' — ' : '')
      + `${(litShare * 100).toFixed(0)}% of a ${wd}x${ht} view drawn; laid ${S.placed}, ${S.steps} steps; ended at ${W.S.hero.r},${W.S.hero.c}`,
  });
})();
