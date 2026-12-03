/* The 3D factory still means what it shows.

   Since 2026-12-03 the factory is a three.js scene that turns, tilts and zooms, painted in
   code round Amber's donut and topping pictures. None of that is checked by the sim cases,
   and all of it can go wrong while the game keeps working underneath:

   1. Every picture loads. A missing topping falls back to a dot, which still plays.
   2. Every tile picks back to itself, near its middle and near its corners, from the
      starting view, turned a quarter, and looking straight down. Placement turns a pointer
      into a tile through the camera; half a tile out and things land beside the click.
   3. A machine is picked by its body, not the floor behind it: it stands up off its tile,
      and at an angle the top of it is over the next tile back.
   4. The scene holds what the grid says: a belt model for every belt tile, a machine for
      every machine, a donut for every donut, and the screen shows terracotta where the
      floor is bare, wood on a belt and hot oil in the fryer.
   5. New floor is in the scene and picks like the kitchen; the hatch can be picked up. */
return (async () => {
  const D = window.__donut;
  const problems = [];
  const notes = [];
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // 1. pictures
  const t0 = performance.now();
  while (Object.values(D.sprites).some((im) => !im.complete) && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
  const bad = Object.entries(D.sprites).filter(([, im]) => !(im.naturalWidth > 0)).map(([k]) => k);
  if (bad.length) problems.push(`pictures missing: ${bad.join(', ')}`);
  notes.push(`${Object.keys(D.sprites).length} pictures`);

  // a small line to look at
  document.getElementById('overlay').hidden = true;
  D.setSpeed(0);
  D.fresh();
  D.grant(100000);
  D.place(1, 3, 'mixer', 0); D.belt(2, 3, 0); D.place(3, 3, 'press', 0); D.belt(4, 3, 0);
  D.place(5, 3, 'fryer', 0); D.belt(6, 3, 0); D.belt(7, 3, 0); D.place(8, 3, 'counter', 0);
  D.step(8);
  D.draw();
  await frame();

  // 2. picking
  const views = [['start', () => {}], ['turned', () => D.turn(1)], ['top-down', () => D.topDown(true)]];
  for (const [name, set] of views) {
    set();
    D.draw(); await frame();
    let wrong = 0, worst = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) {
      for (const [fx, fz] of [[0.5, 0.5], [0.15, 0.15], [0.85, 0.85], [0.15, 0.85]]) {
        const p = D.worldToClient(c + fx, 0, r + fz);
        const hit = D.pickAt(p.x, p.y).floor;
        if (!hit || hit.c !== c || hit.r !== r) { wrong++; worst = `${c},${r} at ${fx},${fz} picked ${hit ? `${hit.c},${hit.r}` : 'nothing'}`; }
      }
    }
    if (wrong) problems.push(`${name}: ${wrong} tile points picked the wrong tile, e.g. ${worst}`);
  }
  D.topDown(false); D.turn(-1); D.draw(); await frame();
  notes.push('every tile picks back from three views');

  // 3. a machine by its body
  const top = D.worldToClient(5.5, 0.36, 3.2);
  const pick = D.pickAt(top.x, top.y);
  if (!pick.thing || pick.thing.c !== 5 || pick.thing.r !== 3) problems.push(`the fryer's top picked ${JSON.stringify(pick.thing)}, the floor under it ${JSON.stringify(pick.floor)}`);

  // 4. the scene and the screen
  const sc = D.scene();
  let belts = 0, machines = 0, items = 0;
  for (const r of Object.keys(D.grid)) for (const t of Object.values(D.grid[r])) {
    if (!t) continue;
    if (t.kind === 'belt') { belts++; items += t.items.length; } else { machines++; items += (t.cur ? 1 : 0) + (t.outBuf ? 1 : 0); }
  }
  if (sc.belts !== belts || sc.machines !== machines) problems.push(`the scene has ${sc.belts} belts and ${sc.machines} machines, the grid ${belts} and ${machines}`);
  if (sc.items !== items) problems.push(`the scene shows ${sc.items} donuts, the factory has ${items}`);
  if (!sc.animals.length) problems.push('nobody at the counter');
  const cv = document.getElementById('floor');
  const shot = document.createElement('canvas');
  shot.width = cv.width; shot.height = cv.height;
  const ctx = shot.getContext('2d');
  ctx.drawImage(cv, 0, 0);
  const k = cv.width / cv.getBoundingClientRect().width, rect = cv.getBoundingClientRect();
  const px = (x, y, z) => { const p = D.worldToClient(x, y, z); const d = ctx.getImageData(Math.round((p.x - rect.left) * k), Math.round((p.y - rect.top) * k), 1, 1).data; return [d[0], d[1], d[2]]; };
  const fl = px(3.5, 0, 6.5), belt = px(6.5, 0.07, 3.5), oil = px(5.3, 0.43, 3.35);
  const rgb = (a) => `rgb(${a.join(',')})`;
  if (!(fl[0] > fl[1] + 25 && fl[1] > fl[2] - 10)) problems.push(`bare floor looks ${rgb(fl)}, not terracotta`);
  if (!(belt[0] > 150 && belt[1] > 110 && belt[2] < belt[1])) problems.push(`a belt looks ${rgb(belt)}, not wood`);
  if (!(oil[0] > 170 && oil[1] > 90 && oil[2] < 110)) problems.push(`the fryer's oil looks ${rgb(oil)}`);
  notes.push(`floor ${rgb(fl)}, belt ${rgb(belt)}, oil ${rgb(oil)}`, `${sc.belts} belts, ${sc.machines} machines, ${sc.items} donuts in the scene`);

  // 5. new floor, and the hatch
  const tiles0 = D.scene().floorTiles;
  if (!D.floor(0, -3, 5, -1)) problems.push('could not build a strip of floor behind the kitchen');
  D.draw(); await frame();
  if (D.scene().floorTiles !== tiles0 + 18) problems.push(`the floor went from ${tiles0} to ${D.scene().floorTiles} tiles`);
  const lp = D.worldToClient(2.5, 0, -2.5);
  const lh = D.pickAt(lp.x, lp.y).floor;
  if (!lh || lh.c !== 2 || lh.r !== -3) problems.push(`a new floor tile picked ${JSON.stringify(lh)}`);
  const hp = D.worldToClient(12.0, 0.66, 4);
  if (!D.pickAt(hp.x, hp.y).hatch) problems.push('the hatch cannot be picked up');

  // 6. a right-drag tilts the camera and leaves the floor alone; a right-click still takes back
  D.topDown(false); D.draw(); await frame();
  const cvs = document.getElementById('floor');
  const at = D.worldToClient(5.5, 0.36, 3.2);
  const ptr = (type, x, y, buttons) => cvs.dispatchEvent(new PointerEvent(type, { pointerId: 7, button: type === 'pointermove' ? -1 : 2, buttons, clientX: x, clientY: y, bubbles: true }));
  const p0 = D.camera.pitch;
  ptr('pointerdown', at.x, at.y, 2); ptr('pointermove', at.x, at.y + 40, 2); ptr('pointermove', at.x, at.y + 80, 2); ptr('pointerup', at.x, at.y + 80, 0);
  const p1 = D.camera.pitch;
  if (!(p1 > p0 + 10)) problems.push(`a right-drag down 80px tilted ${p0.toFixed(1)}° to ${p1.toFixed(1)}°`);
  if (!D.grid[3][5]) problems.push('the right-drag took the fryer away');
  D.draw(); await frame();
  const at2 = D.worldToClient(5.5, 0.36, 3.2);
  ptr('pointerdown', at2.x, at2.y, 2); ptr('pointerup', at2.x, at2.y, 0);
  if (D.grid[3][5]) problems.push('a right-click no longer takes things back');
  notes.push(`right-drag tilted ${p0.toFixed(0)}° to ${p1.toFixed(0)}°`);

  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
})();
